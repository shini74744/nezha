package controller

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/pkg/utils"
	"github.com/nezhahq/nezha/service/singleton"
)

// Only the public, anonymous inventory can enter HTML. Authenticated and gated
// views always obtain data from the regular API after its middleware has run.
func serveAtlasFirstPaint(c *gin.Context, name string, src io.ReadSeeker, status int) bool {
	if name != "link-atlas.html" || status != http.StatusOK || strings.TrimSuffix(c.Request.URL.Path, "/") != "/link-atlas" || singleton.Conf.ForceAuth || frontendPasswordRequired() || c.GetHeader("Authorization") != "" {
		return false
	}
	if _, authenticated := c.Get(model.CtxKeyAuthorizedUser); authenticated {
		return false
	}
	if _, err := c.Cookie("nz-jwt"); err == nil {
		return false
	}
	doc, err := io.ReadAll(src)
	_, _ = src.Seek(0, io.SeekStart)
	marker := []byte("/*__ATLAS_PUBLIC_SNAPSHOT__*/null")
	if err != nil || !bytes.Contains(doc, marker) {
		return false
	}
	graph, err := getLinkAtlas(c)
	if err != nil {
		return false
	}
	// json.Marshal escapes HTML delimiters and JS line separators in administrator-defined names.
	data, err := json.Marshal(graph)
	if err != nil {
		return false
	}
	doc = bytes.Replace(doc, marker, data, 1)
	c.Header("Cache-Control", "private, no-store")
	c.Header("Vary", "Cookie, Authorization")
	http.ServeContent(utils.NewGinCustomWriter(c, status), c.Request, name, time.Time{}, bytes.NewReader(doc))
	return true
}
