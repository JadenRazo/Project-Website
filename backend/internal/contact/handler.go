package contact

import (
	"crypto/sha256"
	"net"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/JadenRazo/Project-Website/backend/internal/common/logger"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ContactRequest struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Subject string `json:"subject"`
	Message string `json:"message"`
	Website string `json:"website"`
}

type ContactSubmission struct {
	ID        string    `gorm:"type:uuid;primaryKey;default:uuid_generate_v4()"`
	Name      string    `gorm:"type:varchar(255);not null"`
	Email     string    `gorm:"type:varchar(255);not null"`
	Subject   string    `gorm:"type:varchar(255)"`
	Message   string    `gorm:"type:text;not null"`
	IPAddress string    `gorm:"type:inet"`
	CreatedAt time.Time `gorm:"autoCreateTime"`
}

func (ContactSubmission) TableName() string {
	return "contact_submissions"
}

type fingerprint [sha256.Size]byte

// rateLimitEntry is one address's message of the day. accepted stays empty until that message was saved or emailed.
type rateLimitEntry struct {
	accepted  fingerprint
	windowEnd time.Time
}

type Handler struct {
	db          *gorm.DB
	emailConfig *EmailConfig
	send        func(*EmailConfig, *EmailMessage) error
	retryPause  time.Duration

	mu         sync.Mutex
	rateLimits map[string]rateLimitEntry
}

func NewHandler(db *gorm.DB, emailCfg *EmailConfig) *Handler {
	h := &Handler{
		db:          db,
		emailConfig: emailCfg,
		send:        SendEmail,
		retryPause:  time.Second,
		rateLimits:  make(map[string]rateLimitEntry),
	}
	go h.cleanupRateLimits()
	return h
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.POST("", h.HandleContactForm)
}

func (h *Handler) HandleContactForm(c *gin.Context) {
	var req ContactRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	if req.Website != "" {
		logger.Info("Honeypot triggered", "ip", c.ClientIP())
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"message": "Message sent successfully",
		})
		return
	}

	req.Name = sanitizeInput(strings.TrimSpace(req.Name))
	req.Email = strings.TrimSpace(req.Email)
	req.Subject = sanitizeInput(strings.TrimSpace(req.Subject))
	req.Message = sanitizeInput(strings.TrimSpace(req.Message))

	if errs := validateContactRequest(&req); len(errs) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Validation failed",
			"details": errs,
		})
		return
	}

	clientIP := c.ClientIP()
	message := messageFingerprint(&req)
	allowed, accepted := h.takeTurn(clientIP, message)
	if !allowed && !accepted {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"success": false,
			"error":   "Too many submissions. Please try again later.",
		})
		return
	}

	// The same message again means that our first answer never arrived. It is already with us.
	if allowed {
		if !h.deliver(&req, clientIP, message) {
			h.giveTurnBack(clientIP)
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"success": false,
				"error":   "Your message could not be sent. Please try again, or write to contact@jadenrazo.dev.",
			})
			return
		}
		h.markAccepted(clientIP, message)
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Message sent successfully",
	})
}

// deliver saves and emails the message. It is true only when at least one of the two worked.
func (h *Handler) deliver(req *ContactRequest, clientIP string, message fingerprint) bool {
	saved := false
	if h.db != nil {
		submission := ContactSubmission{
			Name:      req.Name,
			Email:     req.Email,
			Subject:   req.Subject,
			Message:   req.Message,
			IPAddress: clientIP,
		}
		if err := h.db.Create(&submission).Error; err != nil {
			logger.Error("Failed to save contact submission: ", err)
		} else {
			saved = true
		}
	}

	if h.emailConfig == nil || !h.emailConfig.IsConfigured() {
		if saved {
			logger.Warn("Contact submission saved, but nobody was told: email is not configured")
		} else {
			logger.Error("Contact submission lost: it could not be saved, and email is not configured")
		}
		return saved
	}

	email := &EmailMessage{
		Name:    req.Name,
		Email:   req.Email,
		Subject: req.Subject,
		Message: req.Message,
		Key:     emailKey(message, time.Now()),
	}
	// In production the server is paused as soon as it has answered, so a try in the background would never run.
	err := h.send(h.emailConfig, email)
	if err != nil {
		time.Sleep(h.retryPause)
		err = h.send(h.emailConfig, email)
	}
	if err == nil {
		return true
	}
	if saved {
		logger.Error("Contact submission saved, but nobody was told: its email failed twice: ", err)
	} else {
		logger.Error("Contact submission lost: it could neither be saved nor emailed: ", err)
	}
	return saved
}

func validateContactRequest(req *ContactRequest) []string {
	var errs []string

	if req.Name == "" {
		errs = append(errs, "Name is required")
	} else if len(req.Name) < 2 {
		errs = append(errs, "Name must be at least 2 characters")
	} else if len(req.Name) > 255 {
		errs = append(errs, "Name must be 255 characters or fewer")
	}

	if req.Email == "" {
		errs = append(errs, "Email is required")
	} else if !isValidEmail(req.Email) {
		errs = append(errs, "Invalid email address")
	} else if isDisposableEmail(req.Email) {
		errs = append(errs, "Disposable email addresses are not allowed")
	} else if !acceptsMail(req.Email) {
		errs = append(errs, "Email domain does not accept mail")
	}

	if req.Message == "" {
		errs = append(errs, "Message is required")
	} else if len(req.Message) < 10 {
		errs = append(errs, "Message must be at least 10 characters")
	} else if len(req.Message) > 5000 {
		errs = append(errs, "Message must be 5000 characters or fewer")
	}

	// The column holds 255. A longer one could never be saved.
	if len(req.Subject) > 255 {
		errs = append(errs, "Subject must be 255 characters or fewer")
	}

	if len(errs) == 0 {
		if reason := detectSpam(req); reason != "" {
			errs = append(errs, reason)
		}
	}

	return errs
}

var emailRegex = regexp.MustCompile(`^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$`)

func isValidEmail(email string) bool {
	if len(email) > 254 {
		return false
	}
	return emailRegex.MatchString(email)
}

var disposableDomains = map[string]bool{
	"tempmail.com": true, "throwaway.email": true, "guerrillamail.com": true,
	"guerrillamail.info": true, "mailinator.com": true, "yopmail.com": true,
	"sharklasers.com": true, "guerrillamailblock.com": true, "grr.la": true,
	"dispostable.com": true, "trashmail.com": true, "trashmail.me": true,
	"10minutemail.com": true, "tempail.com": true, "fakeinbox.com": true,
	"mailnesia.com": true, "maildrop.cc": true, "discard.email": true,
	"getnada.com": true, "temp-mail.org": true, "mohmal.com": true,
	"burnermail.io": true, "minutemail.com": true, "tempr.email": true,
	"emailondeck.com": true, "33mail.com": true, "getairmail.com": true,
	"mailsac.com": true, "mytemp.email": true, "tempmailo.com": true,
	"harakirimail.com": true, "spamgourmet.com": true, "trash-mail.com": true,
	"crazymailing.com": true, "mailcatch.com": true, "temp-mail.io": true,
	"mailnull.com": true, "spamfree24.org": true, "jetable.org": true,
}

func isDisposableEmail(email string) bool {
	parts := strings.SplitN(email, "@", 2)
	if len(parts) != 2 {
		return false
	}
	domain := strings.ToLower(parts[1])
	return disposableDomains[domain]
}

// acceptsMail asks the name servers. Tests replace it.
var acceptsMail = hasValidMX

func hasValidMX(email string) bool {
	parts := strings.SplitN(email, "@", 2)
	if len(parts) != 2 {
		return false
	}
	domain := parts[1]
	mx, err := net.LookupMX(domain)
	if err == nil && len(mx) > 0 {
		return true
	}
	addrs, err := net.LookupHost(domain)
	return err == nil && len(addrs) > 0
}

var (
	htmlTagRegex = regexp.MustCompile(`<[^>]*>`)
	urlRegex     = regexp.MustCompile(`https?://[^\s]+`)
)

func sanitizeInput(s string) string {
	s = htmlTagRegex.ReplaceAllString(s, "")
	s = strings.Map(func(r rune) rune {
		if r < 32 && r != '\n' && r != '\r' && r != '\t' {
			return -1
		}
		return r
	}, s)
	return s
}

func detectSpam(req *ContactRequest) string {
	combined := req.Name + " " + req.Subject + " " + req.Message

	urls := urlRegex.FindAllString(combined, -1)
	if len(urls) > 3 {
		return "Message contains too many links"
	}

	upper := 0
	total := 0
	for _, r := range req.Message {
		if unicode.IsLetter(r) {
			total++
			if unicode.IsUpper(r) {
				upper++
			}
		}
	}
	if total > 20 && float64(upper)/float64(total) > 0.7 {
		return "Please avoid excessive use of capital letters"
	}

	lowerMsg := strings.ToLower(combined)
	spamPhrases := []string{
		"buy now", "click here", "free money", "act now",
		"limited time offer", "congratulations you won",
		"earn extra cash", "double your income",
		"no obligation", "risk free", "as seen on",
		"casino online", "online pharmacy",
		"viagra", "cryptocurrency investment",
	}
	for _, phrase := range spamPhrases {
		if strings.Contains(lowerMsg, phrase) {
			return "Message flagged as potential spam"
		}
	}

	if len(req.Message) > 50 {
		words := strings.Fields(req.Message)
		if len(words) > 5 {
			wordCount := make(map[string]int)
			for _, w := range words {
				wordCount[strings.ToLower(w)]++
			}
			for _, count := range wordCount {
				if count > len(words)/2 && count > 3 {
					return "Message appears to contain repetitive content"
				}
			}
		}
	}

	return ""
}

func messageFingerprint(req *ContactRequest) fingerprint {
	return sha256.Sum256([]byte(strings.Join([]string{req.Name, req.Email, req.Subject, req.Message}, "\x00")))
}

const messageWindow = 24 * time.Hour

// takeTurn reserves this address's one message a day. accepted means that this very message is already with us.
func (h *Handler) takeTurn(ip string, message fingerprint) (allowed, accepted bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	now := time.Now()
	if entry, ok := h.rateLimits[ip]; ok && now.Before(entry.windowEnd) {
		return false, entry.accepted == message
	}
	h.rateLimits[ip] = rateLimitEntry{windowEnd: now.Add(messageWindow)}
	return true, false
}

// giveTurnBack lets the visitor try again after a failure of ours.
func (h *Handler) giveTurnBack(ip string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.rateLimits, ip)
}

func (h *Handler) markAccepted(ip string, message fingerprint) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if entry, ok := h.rateLimits[ip]; ok {
		entry.accepted = message
		h.rateLimits[ip] = entry
	}
}

func (h *Handler) cleanupRateLimits() {
	ticker := time.NewTicker(10 * time.Minute)
	defer ticker.Stop()
	for now := range ticker.C {
		h.mu.Lock()
		for ip, entry := range h.rateLimits {
			if now.After(entry.windowEnd) {
				delete(h.rateLimits, ip)
			}
		}
		h.mu.Unlock()
	}
}
