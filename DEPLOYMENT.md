# Deployment guide

One Linux server, one domain (`support.example.com` below), with [Caddy](https://caddyserver.com)
for HTTPS. The dashboard has **no login of its own**, so the web server must protect it.

## 1. Build

```sh
cd frontend && npm ci && npm run build    # creates frontend/dist
cd ../backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## 2. Configure `backend/.env`

```ini
GROQ_API_KEY=your-key
# Long random value, e.g. from: python3 -c "import secrets; print(secrets.token_urlsafe(32))"
ADMIN_API_KEY=your-long-random-value
# Your dashboard and every website that shows the widget
CORS_ORIGINS=["https://support.example.com","https://www.example.com"]
DATABASE_URL=sqlite:///./support.db
```

Never commit `.env`.

**PostgreSQL (recommended for real traffic):** run `.venv/bin/pip install "psycopg[binary]"` and set
`DATABASE_URL=postgresql+psycopg://user:password@localhost/support`.

## 3. Run the backend

```sh
cd backend
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --proxy-headers
```

Keep it running with systemd or a similar service manager, with `backend` as the working
directory. Use **one** process: rate limiting and the search index are not shared between processes.

## 4. Caddy

Create a password hash with `caddy hash-password`, then:

```caddy
support.example.com {
    # Public: the widget and the customer API
    @public path /widget.js /demo /api/health /api/widget/* /api/conversations /api/conversations/* /api/escalations /api/feedback
    handle @public {
        reverse_proxy 127.0.0.1:8000 {
            header_up -X-Admin-Key
        }
    }

    # Staff only: dashboard and admin API
    handle {
        # Stops other websites using a staff member's saved password (CSRF)
        @crosssite {
            path /api/*
            header Sec-Fetch-Site cross-site
        }
        respond @crosssite 403
        basic_auth {
            staff PASTE_PASSWORD_HASH_HERE
        }
        handle /api/* {
            reverse_proxy 127.0.0.1:8000 {
                header_up X-Admin-Key "your-long-random-value"
            }
        }
        handle {
            root * /srv/support/frontend/dist
            file_server
        }
    }
}
```

## 5. Check

- `https://support.example.com/api/health` returns `{"status":"ok"}`.
- `https://support.example.com/api/admin/settings` asks for a password.
- `https://support.example.com/demo` shows the widget and it answers.
- The dashboard asks for a password and then loads.

Add the widget to your website:

```html
<script src="https://support.example.com/widget.js" defer></script>
```

If your website uses a Content Security Policy, allow `https://support.example.com` in
`script-src` and `connect-src`, and allow inline styles (`style-src 'unsafe-inline'`).

## Backups

Back up the database (`backend/support.db` or your PostgreSQL database) and `backend/.env`.
`backend/data/` can be rebuilt automatically.
