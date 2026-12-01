package sshlogin

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// Import synthetic records into private journal files, never the host's journal.
func TestJournalRealFollowAndRotation(t *testing.T) {
	importer, err := exec.LookPath("systemd-journal-remote")
	if err != nil {
		t.Skip("systemd-journal-remote fixture unavailable")
	}
	reader, err := exec.LookPath("journalctl")
	if err != nil {
		t.Skip("journalctl unavailable")
	}
	dir := t.TempDir()
	bin := t.TempDir()
	t.Setenv("DDNZ_TEST_READER", reader)
	t.Setenv("DDNZ_TEST_JOURNAL", dir)
	if err = os.WriteFile(filepath.Join(bin, "journalctl"), []byte("#!/bin/sh\nexec \"$DDNZ_TEST_READER\" --directory=\"$DDNZ_TEST_JOURNAL\" \"$@\"\n"), 0700); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+":"+os.Getenv("PATH"))
	boot, err := os.ReadFile("/proc/sys/kernel/random/boot_id")
	if err != nil {
		t.Fatal(err)
	}
	bootID := strings.ReplaceAll(strings.TrimSpace(string(boot)), "-", "")
	write := func(file string, first, n int) {
		t.Helper()
		var buf strings.Builder
		for i := first; i < first+n; i++ {
			fmt.Fprintf(&buf, "__REALTIME_TIMESTAMP=%d\n_BOOT_ID=%s\n_COMM=sshd\nMESSAGE=Accepted publickey for test%d from 192.0.2.12 port 5000 ssh2\n\n", time.Now().UnixMicro(), bootID, i)
		}
		cmd := exec.Command(importer, "--output="+filepath.Join(dir, file), "-")
		cmd.Stdin = strings.NewReader(buf.String())
		if out, e := cmd.CombinedOutput(); e != nil {
			t.Fatalf("journal export import: %v: %s", e, out)
		}
	}
	write("system.journal", 0, 1)
	c := collector{}
	defer c.closeJournal()
	if e := c.initializeSources(context.Background(), nil, nil, run); e != nil || c.Cursor.Journal == "" || c.Cursor.Offset == 0 {
		t.Fatalf("initialize journal: %v %+v", e, c.Cursor)
	}
	write("system.journal", 1, 25)
	backlog := collectJournalEvents(t, &c, 25, 5)
	stream := c.follow
	write("user-1000.journal", 26, 1)
	next := collectJournalEvents(t, &c, 1, 1)
	for i, e := range append(backlog, next...) {
		if !e.Success || e.Username != fmt.Sprintf("test%d", i+1) {
			t.Fatalf("unexpected entry %d: %+v", i, e)
		}
	}
	if c.follow != stream {
		t.Fatal("unexpected journal follower restart on new file")
	}
}
