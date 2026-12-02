# Personal Finance Manager

React + shadcn/ui + Tailwind · Node/Express · Prisma · PostgreSQL (pgAdmin) · MCP server

```
finance-manager/
├── server/       Express REST API + Prisma + recurring-transaction cron job
├── client/       React (Vite) + shadcn/ui + Recharts
└── mcp-server/   MCP server so Claude can read/write your finances
```

## 1. Database (pgAdmin)
1. Open pgAdmin → right-click **Databases → Create → Database…** → name it `finance_manager`.
2. `cd server && cp .env.example .env` and put your postgres password in `DATABASE_URL`.

## 2. Backend
```bash
cd server
npm install
npx prisma migrate dev --name init   # creates all tables
npm run db:seed                      # default categories
npm run db:seed:sample               # OPTIONAL: 6 months of fake data so charts have something to show
npm run dev                          # http://localhost:5000  (check /api/health)
```
Refresh the database in pgAdmin → Schemas → public → Tables to see the tables.

## Login (single user)
Add `JWT_SECRET` to `server/.env` (see `.env.example`), then create your account:
```bash
cd server
npx prisma migrate dev --name add_user
npm run create-user -- you@example.com "a strong password"
```
Run `create-user` again with the same email to reset your password.

## 3. Frontend (shadcn/ui setup - one time)
```bash
cd client
npm install
npx shadcn@latest init      # Style: New York, Base color: Neutral (accept the defaults)
npx shadcn@latest add button card input textarea select dialog alert-dialog table badge progress sonner
npm run dev                 # http://localhost:5173
```
`init` writes `components.json` and the theme variables into `src/index.css`.
Optional: copy `client/.env.example` to `.env` to change the currency (e.g. `VITE_CURRENCY=NPR`).

## 4. MCP server (let Claude use your finance data)
```bash
cd mcp-server && npm install
npm run inspect     # opens the MCP Inspector to try every tool (backend must be running)
```
Claude Desktop → Settings → Developer → Edit Config:
```json
{
  "mcpServers": {
    "finance-manager": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/finance-manager/mcp-server/src/index.js"],
      "env": {
        "API_URL": "http://localhost:5000/api",
        "FINANCE_EMAIL": "you@example.com",
        "FINANCE_PASSWORD": "your password"
      }
    }
  }
}
```
Restart Claude Desktop, then try: *"Add a $12 Food expense for lunch today"* or *"How am I doing against my budgets this month?"*

Tools: `list_categories`, `add_transaction`, `list_transactions`, `delete_transaction`, `get_monthly_summary`,
`get_category_breakdown`, `get_spending_trend`, `get_budget_summary`, `set_budget`, `list_savings_goals`,
`create_savings_goal`, `contribute_to_goal`.

## Run everything with one command
From the root: `npm install && npm run install:all && npm run dev`

## 4-day plan (learn it after it works)
| Day | Do | Read/learn |
|---|---|---|
| 1 | DB + backend running, test endpoints in Postman | `prisma/schema.prisma`, `routes/transactions.js`, `routes/categories.js` |
| 2 | Frontend setup, Transactions + Categories pages | `lib/api.js`, `TransactionForm.jsx`, `pages/Transactions.jsx` |
| 3 | Dashboard, Budgets, Goals | `routes/reports.js`, `routes/budgets.js`, `pages/Dashboard.jsx` |
| 4 | Reports, Recurring, MCP server, polish, screenshots | `jobs/recurring.js`, `mcp-server/src/index.js` |

## Design notes
- Money is `Decimal(12,2)` in Postgres; the API returns numbers.
- Dates are `DATE` columns handled in UTC so they never shift by a day.
- Budgets: spending is computed per calendar month, so it resets automatically; the first time a new month is opened, last month's budget amounts are copied forward.
- Deleting a category with transactions needs confirmation; its transactions move to the default "Other" category.
- Recurring job runs at startup and daily at 00:05, and catches up on missed days. Use **Run due now** on the Recurring page to test it.
- Goals auto-complete when the saved amount reaches the target (or mark them completed manually).

## API
See the endpoint list in the project brief. Extra: `GET/POST/PUT/DELETE /api/recurring`, `POST /api/recurring/run`.
