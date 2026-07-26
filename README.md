# Stock Inventory Management App

A simple stock/inventory management system with a Flask + MongoDB backend and a
vanilla HTML/CSS/JS frontend. Tracks items, stock-in/stock-out transactions,
and financial analytics (revenue, COGS, profit margin, low-stock alerts).

## Project structure

```
stock_inventory_app/
├── backend/
│   ├── app.py            # Flask API routes
│   ├── database.py       # MongoDB access layer (+ in-memory fallback mode)
│   ├── requirements.txt
│   ├── Procfile           # for Render/Heroku-style deploys
│   ├── render.yaml        # Render deployment config
│   └── .env.example       # template for local environment variables
└── frontend/
    ├── index.html
    ├── css/styles.css
    ├── js/api.js
    ├── js/app.js
    ├── js/analytics.js
    ├── js/config.js       # where the frontend stores the backend API URL
    └── vercel.json         # Vercel deployment config
```

Note: if `MONGO_URI` isn't set, `database.py` automatically falls back to an
in-memory mock dataset so the app still runs for demos — but data won't persist
across restarts. Setting up MongoDB Atlas (below) is what gives you real,
persistent storage.

---

## 1. Set up MongoDB Atlas

1. **Create an account / log in** at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. **Create a free cluster**: click *Build a Database* → choose the free *M0* tier → pick a cloud provider/region close to you → *Create*.
3. **Create a database user**:
   - Go to *Database Access* (left sidebar) → *Add New Database User*.
   - Choose *Password* auth, set a username and a strong password (save these — you'll need them for the connection string).
   - Give it *Read and write to any database* (or scope it to your database).
4. **Allow network access**:
   - Go to *Network Access* → *Add IP Address*.
   - For local development you can add your current IP, or `0.0.0.0/0` (allow from anywhere) to keep things simple while testing — tighten this later for production.
   - When deploying to Render, also add `0.0.0.0/0`, since Render's outbound IPs aren't fixed on the free tier.
5. **Get your connection string**:
   - Go to *Database* → click *Connect* on your cluster → *Drivers* → select Python.
   - Copy the connection string, it looks like:
     ```
     mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
     ```
   - Replace `<username>` and `<password>` with the database user credentials from step 3 (URL-encode any special characters in the password).
   - Add your database name to the path, e.g.:
     ```
     mongodb+srv://myuser:mypassword@cluster0.xxxxx.mongodb.net/inventory_db?retryWrites=true&w=majority
     ```

---

## 2. Where credentials go

The app reads credentials from **environment variables**, never hardcode them in code.

### Local development
1. In `backend/`, copy the example file:
   ```bash
   cp .env.example .env
   ```
2. Edit `backend/.env`:
   ```
   MONGO_URI=mongodb+srv://myuser:mypassword@cluster0.xxxxx.mongodb.net/inventory_db?retryWrites=true&w=majority
   DB_NAME=inventory_db
   PORT=5000
   ```
3. `database.py` loads this automatically via `python-dotenv` (`load_dotenv()`), so nothing else needs to change.
4. **Do not commit `.env`** — add it to `.gitignore` if it isn't already, since it contains your live database password.

### Production (Render)
`render.yaml` already declares the needed env vars but marks `MONGO_URI` as `sync: false`, meaning Render won't store it in the repo — you set it manually in the dashboard:
1. Push the repo to GitHub and create a new **Web Service** on [Render](https://render.com), pointing at the `backend/` folder.
2. Render will pick up `render.yaml` / `Procfile` and run `gunicorn app:app` after `pip install -r requirements.txt`.
3. In the Render dashboard, go to your service → *Environment* → add:
   - `MONGO_URI` → your full Atlas connection string
   - `DB_NAME` → `inventory_db` (already defaulted in render.yaml, but confirm it)
4. Save — Render redeploys automatically with the new environment variables.

### Frontend (Vercel)
The frontend doesn't need Mongo credentials at all — it only needs to know your backend's URL. `frontend/js/config.js` stores this in the browser's `localStorage` (key: `inventory_app_api_url`), defaulting to `http://localhost:5000`. After deploying the backend, open the deployed frontend and set the API URL (there should be a settings input in the UI, or run in the browser console):
```js
localStorage.setItem('inventory_app_api_url', 'https://your-backend.onrender.com');
```
Deploy the frontend itself by importing `frontend/` as a project in [Vercel](https://vercel.com) — `vercel.json` is already set up for single-page routing.

---

## 3. Running locally

**Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # then edit with your Atlas URI
python app.py
```
Backend runs at `http://localhost:5000`. Check `http://localhost:5000/api/health` — it should report `"mongodb_connected": true` once Atlas is wired up correctly.

**Frontend:**
Just open `frontend/index.html` in a browser, or serve it with any static server, e.g.:
```bash
cd frontend
python -m http.server 5500
```

---

## 4. Default login

There's a seeded fallback admin account (only used in in-memory mode, before any users are registered in Mongo):
- Username: `admin`
- Password: `admin123`

Use `/api/auth/register` to create real users once MongoDB is connected — **change or remove the default credentials before any real deployment.**

---

## 5. API reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check + Mongo connection status |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/register` | Register a user |
| GET | `/api/items` | List items (`?search=&category=&low_stock=true`) |
| POST | `/api/items` | Create item |
| GET/PUT/DELETE | `/api/items/<item_id>` | Get/update/delete a single item |
| POST | `/api/transactions/stock-in` | Record a purchase (increases stock) |
| POST | `/api/transactions/stock-out` | Record a sale (decreases stock) |
| GET | `/api/transactions` | List transaction history |
| GET | `/api/analytics/summary` | Inventory valuation + financial summary |

---

## 6. Security notes before going live

- Rotate the Atlas database password if it was ever shared/committed.
- Restrict Atlas *Network Access* to known IPs where possible instead of `0.0.0.0/0`.
- Tighten CORS in `app.py` (`CORS(app, resources={r"/api/*": {"origins": "*"}})`) to your actual frontend domain instead of `*`.
- Replace the placeholder `token` in `/api/auth/login` with a real signed session/JWT before using this beyond a demo.
