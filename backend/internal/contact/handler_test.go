package contact

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	appconfig "github.com/JadenRazo/Project-Website/backend/internal/app/config"
	"github.com/JadenRazo/Project-Website/backend/internal/common/logger"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestMain(m *testing.M) {
	if err := logger.InitLogger(&appconfig.LoggingConfig{Level: "panic", Output: "stdout"}, "contact-test", "test"); err != nil {
		panic(err)
	}
	os.Exit(m.Run())
}

const table = `CREATE TABLE contact_submissions (
	id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
	name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT, message TEXT NOT NULL, ip_address TEXT, created_at DATETIME
)`

const hello = `{"name":"Ada","email":"ada@example.com","subject":"","message":"Hello, are you free in March?"}`

// mailbox stands in for the email service. It fails as often as the test asks.
type mailbox struct {
	mu    sync.Mutex
	fails int
	tries []string
}

func (m *mailbox) send(_ *EmailConfig, msg *EmailMessage) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.tries = append(m.tries, msg.Key)
	if len(m.tries) <= m.fails {
		return errors.New("resend is unavailable")
	}
	return nil
}

func (m *mailbox) keys() []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]string(nil), m.tries...)
}

type setup struct {
	database string // "", "works" or "broken"
	email    bool
	fails    int
}

func start(t *testing.T, s setup) (*gin.Engine, *gorm.DB, *mailbox) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	acceptsMail = func(string) bool { return true }
	t.Cleanup(func() { acceptsMail = hasValidMX })

	var db *gorm.DB
	if s.database != "" {
		var err error
		if db, err = gorm.Open(sqlite.Open(t.TempDir()+"/contact.db"), &gorm.Config{}); err != nil {
			t.Fatal(err)
		}
		if s.database == "works" {
			if err := db.Exec(table).Error; err != nil {
				t.Fatal(err)
			}
		}
		t.Cleanup(func() {
			if raw, err := db.DB(); err == nil {
				_ = raw.Close()
			}
		})
	}
	cfg := &EmailConfig{}
	if s.email {
		cfg = &EmailConfig{ResendAPIKey: "test", ToEmail: "owner@example.com"}
	}
	mail := &mailbox{fails: s.fails}
	h := NewHandler(db, cfg)
	h.send = mail.send
	h.retryPause = time.Millisecond

	r := gin.New()
	h.RegisterRoutes(r.Group("/contact"))
	return r, db, mail
}

func post(t *testing.T, r *gin.Engine, body string) (int, bool) {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/contact", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	var answer struct {
		Success bool `json:"success"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &answer); err != nil {
		t.Fatalf("answer is not JSON: %q", w.Body.String())
	}
	return w.Code, answer.Success
}

func rows(t *testing.T, db *gorm.DB) int64 {
	t.Helper()
	var n int64
	if err := db.Model(&ContactSubmission{}).Count(&n).Error; err != nil {
		t.Fatal(err)
	}
	return n
}

func TestSaysSentOnlyWhenTheMessageArrivedSomewhere(t *testing.T) {
	tests := []struct {
		name   string
		setup  setup
		status int
	}{
		{"saved and emailed", setup{database: "works", email: true}, 200},
		{"saved, email fails", setup{database: "works", email: true, fails: 9}, 200},
		{"saved, no email configured", setup{database: "works"}, 200},
		{"not saved, emailed", setup{database: "broken", email: true}, 200},
		{"no database, emailed", setup{email: true}, 200},
		{"neither saved nor emailed", setup{database: "broken", email: true, fails: 9}, 503},
		{"not saved, no email configured", setup{database: "broken"}, 503},
		{"no database, email fails", setup{email: true, fails: 9}, 503},
		{"no database, no email configured", setup{}, 503},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			r, _, _ := start(t, test.setup)
			status, success := post(t, r, hello)
			if status != test.status || success != (test.status == 200) {
				t.Fatalf("got %d, success %v, want %d", status, success, test.status)
			}
		})
	}
}

func TestAFailureOfOursDoesNotUseUpTheVisitorsMessage(t *testing.T) {
	r, _, mail := start(t, setup{email: true, fails: 2})
	if status, _ := post(t, r, hello); status != 503 {
		t.Fatalf("first try: got %d, want 503", status)
	}
	if status, success := post(t, r, hello); status != 200 || !success {
		t.Fatalf("second try: got %d, success %v, want 200", status, success)
	}
	if n := len(mail.keys()); n != 3 {
		t.Fatalf("got %d emails tried, want 3", n)
	}
}

func TestTheSameMessageAgainIsNotRefusedAndNotStoredTwice(t *testing.T) {
	r, db, mail := start(t, setup{database: "works", email: true})
	for i := 0; i < 2; i++ {
		if status, success := post(t, r, hello); status != 200 || !success {
			t.Fatalf("try %d: got %d, success %v, want 200", i+1, status, success)
		}
	}
	if n := rows(t, db); n != 1 {
		t.Fatalf("got %d rows, want 1", n)
	}
	if n := len(mail.keys()); n != 1 {
		t.Fatalf("got %d emails, want 1", n)
	}
	if status, success := post(t, r, strings.Replace(hello, "March", "April", 1)); status != 429 || success {
		t.Fatalf("another message: got %d, success %v, want 429", status, success)
	}
}

func TestAFailedEmailIsTriedOnceMoreWithTheSameKeyBeforeTheAnswer(t *testing.T) {
	r, _, mail := start(t, setup{email: true, fails: 1})
	if status, success := post(t, r, hello); status != 200 || !success {
		t.Fatalf("got %d, success %v, want 200", status, success)
	}
	keys := mail.keys()
	if len(keys) != 2 || keys[0] == "" || keys[0] != keys[1] {
		t.Fatalf("got keys %q, want the same one twice", keys)
	}
}

func TestOnlyOneOfManyMessagesAtOnceIsTaken(t *testing.T) {
	r, db, _ := start(t, setup{database: "works", email: true})
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodPost, "/contact", strings.NewReader(hello))
			r.ServeHTTP(httptest.NewRecorder(), req)
		}()
	}
	wg.Wait()
	if n := rows(t, db); n != 1 {
		t.Fatalf("got %d rows, want 1", n)
	}
}

func TestABotStillHearsSentAndNothingIsKept(t *testing.T) {
	r, db, mail := start(t, setup{database: "works", email: true})
	status, success := post(t, r, strings.Replace(hello, `"subject"`, `"website":"https://spam.example","subject"`, 1))
	if status != 200 || !success || rows(t, db) != 0 || len(mail.keys()) != 0 {
		t.Fatalf("got %d, success %v, %d rows, %d emails", status, success, rows(t, db), len(mail.keys()))
	}
}

func TestASubjectThatCannotBeSavedIsRefusedInWords(t *testing.T) {
	r, _, _ := start(t, setup{database: "works", email: true})
	long := strings.Replace(hello, `"subject":""`, `"subject":"`+strings.Repeat("a", 256)+`"`, 1)
	if status, success := post(t, r, long); status != 400 || success {
		t.Fatalf("got %d, success %v, want 400", status, success)
	}
}
