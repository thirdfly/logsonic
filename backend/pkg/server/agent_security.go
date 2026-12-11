package server

import (
	"net"
	"net/http"
	"net/url"
	"strings"
)

// agentLoopbackOnly is the default guard for /api/v1/agent/*: both the Host
// header and the peer address must be loopback. Agent tools can read local
// paths and named AWS profiles, so that ability stays confined to local
// callers even when the rest of LogSonic serves a LAN.
var agentLoopbackOnly = agentGuard(false)

// agentGuard builds the middleware protecting the /api/v1/agent/* routes.
//
// allowNonLoopback (LOGSONIC_AGENT_ALLOW_NON_LOOPBACK / -agent-allow-non-loopback)
// drops the two loopback checks, which is what makes the Agent usable through
// a Docker port mapping or from a LAN address: there the peer is the Docker
// gateway (e.g. 172.17.0.1), never 127.0.0.1. The cross-site and foreign-origin
// checks stay in place either way, because those are what stop another website
// from driving the Agent on the user's behalf.
func agentGuard(allowNonLoopback bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if strings.EqualFold(strings.TrimSpace(r.Header.Get("Sec-Fetch-Site")), "cross-site") {
				http.Error(w, "cross-site request forbidden", http.StatusForbidden)
				return
			}

			if !allowNonLoopback {
				requestHost := requestHostname(r)
				if requestHost == "" || !isLoopbackHost(requestHost) {
					http.Error(w, "agent routes require a loopback host", http.StatusForbidden)
					return
				}
				host, _, err := net.SplitHostPort(r.RemoteAddr)
				if err != nil || !net.ParseIP(host).IsLoopback() {
					http.Error(w, "agent routes require loopback", http.StatusForbidden)
					return
				}
			}

			if origin := r.Header.Get("Origin"); origin != "" {
				u, err := url.Parse(origin)
				if err != nil || u.Host == "" || u.User != nil ||
					u.Opaque != "" || u.Path != "" || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" {
					http.Error(w, "foreign origin forbidden", http.StatusForbidden)
					return
				}
				if allowNonLoopback {
					// Relaxed mode accepts the origin the browser actually used
					// (same-origin), plus loopback origins so the split dev
					// setup (frontend :8081 -> backend :8080) keeps working
					// once the switch is on.
					if !strings.EqualFold(u.Host, r.Host) && !isLoopbackHost(u.Hostname()) {
						http.Error(w, "foreign origin forbidden", http.StatusForbidden)
						return
					}
				} else if u.Scheme != "http" || !isLoopbackHost(u.Hostname()) {
					http.Error(w, "foreign origin forbidden", http.StatusForbidden)
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}
