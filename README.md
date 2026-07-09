# Corporate Visitor Pass & Lobby Management System

This capstone project is a full-stack application for a secure lobby visitor management workflow.

## Features

- Guard dashboard for visitor registration
- Host employee approval workflow
- Real-time updates using Socket.IO
- MongoDB Atlas backend for persistence
- Authentication with JWT

## Folder structure

- `server/` - Express backend, MongoDB models, Socket.IO real-time notifications
- `client/` - React frontend

## Getting started

1. Open terminal in `capstone project/server`
2. Run `npm install`
3. Run `npm start`
4. Open terminal in `capstone project/client`
5. Run `npm install`
6. Run `npm start`

## Deployment

- Backend: deploy on a Node.js hosting platform with env var `MONGO_URI`, `PORT`, `JWT_SECRET`, `CLIENT_ORIGIN`
- Frontend: build using `npm run build` and serve as static files, or deploy to Netlify/Vercel

## Atlas credentials

The project uses the MongoDB Atlas URI from `.env` in the backend. Update with your own secure credentials before production.
