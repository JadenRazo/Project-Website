package status

import (
	"strings"
	"sync"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

// statementLog records every statement GORM sends, so a test can prove that none alters a table.
type statementLog struct {
	mu   sync.Mutex
	seen []string
}

func (l *statementLog) attach(t *testing.T, db *gorm.DB) {
	t.Helper()
	record := func(tx *gorm.DB) {
		l.mu.Lock()
		defer l.mu.Unlock()
		l.seen = append(l.seen, tx.Statement.SQL.String())
	}
	if err := db.Callback().Raw().After("gorm:raw").Register("test:record_raw", record); err != nil {
		t.Fatal(err)
	}
}

func (l *statementLog) altering() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	var out []string
	for _, s := range l.seen {
		if strings.Contains(strings.ToUpper(s), "ALTER ") {
			out = append(out, s)
		}
	}
	return out
}

// changing returns every recorded statement that creates, alters or drops something.
func (l *statementLog) changing() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	var out []string
	for _, s := range l.seen {
		u := strings.ToUpper(strings.TrimSpace(s))
		if strings.HasPrefix(u, "CREATE ") || strings.HasPrefix(u, "ALTER ") || strings.HasPrefix(u, "DROP ") {
			out = append(out, s)
		}
	}
	return out
}

func openTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+t.Name()+"?mode=memory&cache=shared&_pragma=foreign_keys(1)"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	return db
}

// The tables as backend/schema.sql creates them: varchar columns and a view that reads them.
const schemaOwnedTables = `
CREATE TABLE incidents (
    id INTEGER PRIMARY KEY, service VARCHAR(255) NOT NULL, title VARCHAR(255) NOT NULL, description TEXT,
    status VARCHAR(50) NOT NULL, severity VARCHAR(50) NOT NULL, started_at DATETIME NOT NULL, resolved_at DATETIME,
    created_at DATETIME, updated_at DATETIME);
CREATE TABLE status_history (
    id INTEGER PRIMARY KEY, service VARCHAR(255) NOT NULL, status VARCHAR(50) NOT NULL, latency BIGINT, error TEXT,
    checked_at DATETIME NOT NULL);
CREATE VIEW service_status_overview AS
    SELECT sh.service, COUNT(i.id) AS active_incidents FROM status_history sh
    LEFT JOIN incidents i ON i.service = sh.service AND i.status != 'resolved' GROUP BY sh.service;
`

func columnTypes(t *testing.T, db *gorm.DB, table string) map[string]string {
	t.Helper()
	rows, err := db.Raw("SELECT name, type FROM pragma_table_info(?)", table).Rows()
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var name, typ string
		if err := rows.Scan(&name, &typ); err != nil {
			t.Fatal(err)
		}
		out[name] = strings.ToUpper(typ)
	}
	return out
}

func TestEnsureStatusTablesLeavesSchemaOwnedTablesAlone(t *testing.T) {
	db := openTestDB(t)
	for _, stmt := range strings.Split(schemaOwnedTables, ";\n") {
		if strings.TrimSpace(stmt) == "" {
			continue
		}
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("schema fixture: %v", err)
		}
	}
	before := columnTypes(t, db, "incidents")

	log := &statementLog{}
	log.attach(t, db)
	if err := ensureStatusTables(db); err != nil {
		t.Fatalf("ensureStatusTables on existing tables: %v", err)
	}
	if got := log.altering(); len(got) != 0 {
		t.Fatalf("existing tables must not be altered, got %q", got)
	}
	after := columnTypes(t, db, "incidents")
	if before["service"] != "VARCHAR(255)" || after["service"] != before["service"] {
		t.Fatalf("incidents.service changed type: before %q, after %q", before["service"], after["service"])
	}
	var views int64
	if err := db.Raw("SELECT COUNT(*) FROM sqlite_master WHERE type = 'view' AND name = 'service_status_overview'").Scan(&views).Error; err != nil || views != 1 {
		t.Fatalf("the view that depends on the tables must survive: count %d, err %v", views, err)
	}
}

// The start-up path itself, as NewService runs it: an existing schema must cost no ALTER, no breaker
// failure and no degraded state. This fails if initializeDatabase goes back to AutoMigrate.
func TestInitializeDatabaseOnSchemaOwnedTablesRecordsNoFailure(t *testing.T) {
	db := openTestDB(t)
	for _, stmt := range strings.Split(schemaOwnedTables, ";\n") {
		if strings.TrimSpace(stmt) == "" {
			continue
		}
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("schema fixture: %v", err)
		}
	}
	log := &statementLog{}
	log.attach(t, db)

	s := &Service{db: NewStatusDatabase(nil, db), originalDB: db}
	s.initializeDatabase()

	if got := log.altering(); len(got) != 0 {
		t.Fatalf("start-up must not alter existing tables, got %q", got)
	}
	if stats := s.db.GetCircuitBreakerStats(); stats.Failures != 0 {
		t.Fatalf("start-up recorded %d breaker failure(s): %v", stats.Failures, s.db.GetLastError())
	}
	if !s.db.IsHealthy() {
		t.Fatalf("start-up left the status database %s: %v", s.db.GetStatusString(), s.db.GetLastError())
	}
	var n int64
	if err := db.Raw("SELECT COUNT(*) FROM service_status_overview").Scan(&n).Error; err != nil {
		t.Fatalf("the dependent view must still be readable: %v", err)
	}
}

// The same start-up path on a database with no status tables: they are created, and nothing is recorded as a failure.
func TestInitializeDatabaseCreatesMissingTables(t *testing.T) {
	db := openTestDB(t)
	s := &Service{db: NewStatusDatabase(nil, db), originalDB: db}
	s.initializeDatabase()

	for _, model := range []interface{}{&Incident{}, &StatusHistory{}} {
		if !db.Migrator().HasTable(model) {
			t.Fatalf("start-up did not create the table for %T", model)
		}
	}
	if stats := s.db.GetCircuitBreakerStats(); stats.Failures != 0 {
		t.Fatalf("start-up recorded %d breaker failure(s): %v", stats.Failures, s.db.GetLastError())
	}
}

func TestEnsureStatusTablesCreatesMissingTables(t *testing.T) {
	db := openTestDB(t)
	if err := ensureStatusTables(db); err != nil {
		t.Fatalf("ensureStatusTables on an empty database: %v", err)
	}
	for _, model := range []interface{}{&Incident{}, &StatusHistory{}} {
		if !db.Migrator().HasTable(model) {
			t.Fatalf("table for %T was not created", model)
		}
	}
	if err := db.Create(&StatusHistory{Service: "api", Status: "operational"}).Error; err != nil {
		t.Fatalf("created table is not usable: %v", err)
	}
	// A second call issues no statement that creates or alters anything.
	log := &statementLog{}
	log.attach(t, db)
	if err := ensureStatusTables(db); err != nil {
		t.Fatalf("second call: %v", err)
	}
	if got := log.changing(); len(got) != 0 {
		t.Fatalf("second call must change nothing, got %q", got)
	}
}
