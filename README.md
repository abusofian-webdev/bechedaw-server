# Bechedaw.com — Server API

Backend REST API for **Bechedaw.com**, a role-based community buy & sell marketplace built with **Express.js**, **TypeScript**, **MongoDB (Mongoose)**, **BetterAuth**, **Stripe**, and **Google Gemini API**.

## Key Features

- **Role-Based Access Control (RBAC):** Supports `user`, `seller`, and `admin` roles with JWT verification middleware.
- **Public Marketplace API:** Search, filter, sort, and paginate listings and categories.
- **Stripe Payment Integration:** Checkout session creation and server-side payment verification.
- **Analytics Pipelines:** MongoDB aggregation pipelines powering seller and admin dashboard metrics.
- **AI Shopping Assistant:** Context-aware chat endpoint using Google Gemini API grounded in live marketplace listings.
- **Role Management:** Dedicated endpoints for seller applications, listing moderation, order tracking, and user administration.

## Tech Stack

- **Runtime & Framework:** Node.js, Express.js, TypeScript
- **Database:** MongoDB Atlas & Mongoose
- **Authentication:** BetterAuth / JWT (`jose`)
- **Payments:** Stripe SDK
- **AI:** Google Generative AI (`@google/generative-ai`)

## Getting Started

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build TypeScript to JavaScript
npm run build

# Start production server
npm start
