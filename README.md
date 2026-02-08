\# ♟️ Real-Time Multiplayer Chess



A full-stack real-time multiplayer chess application built with Next.js, Socket.IO, and PostgreSQL.



\## 🎮 Features



\- ✅ Real-time multiplayer gameplay

\- ✅ User authentication (register/login)

\- ✅ Matchmaking system

\- ✅ Legal move validation

\- ✅ Move history tracking

\- ✅ Resignation \& draw offers

\- ✅ Board flip for each player

\- ✅ Click-to-move interface



\## 🛠️ Tech Stack



\*\*Frontend:\*\*

\- Next.js 15

\- React 19

\- TypeScript

\- Tailwind CSS v4

\- Socket.IO Client

\- react-chessboard 4.7.2

\- chess.js



\*\*Backend:\*\*

\- Node.js

\- Express

\- Socket.IO

\- Prisma ORM

\- PostgreSQL

\- JWT Authentication

\- bcrypt



\## 📦 Installation



\### Prerequisites

\- Node.js 18+ 

\- PostgreSQL 16



\### Backend Setup



1\. Navigate to backend folder:

```bash

cd backend

npm install

```



2\. Create `.env` file:

```env

DATABASE\_URL="postgresql://postgres:YOUR\_PASSWORD@localhost:5432/chess\_db?schema=public"

JWT\_SECRET="your-secret-key-change-in-production"

PORT=5000

NODE\_ENV="development"

```



3\. Run database migrations:

```bash

npx prisma migrate dev

npx prisma generate

```



4\. Start backend server:

```bash

npm run dev

```



Server runs on http://localhost:5000



\### Frontend Setup



1\. Navigate to frontend folder:

```bash

cd frontend

npm install

```



2\. Start development server:

```bash

npm run dev

```



Frontend runs on http://localhost:3000



\## 🎯 Usage



1\. Register a new account

2\. Login

3\. Click "Find Game" in the lobby

4\. Open another browser window (incognito) and login as a different user

5\. Both players click "Find Game"

6\. Play chess in real-time!



\## 📁 Project Structure

```

chess-app/

├── backend/

│   ├── prisma/

│   │   └── schema.prisma

│   ├── src/

│   │   ├── controllers/

│   │   ├── middleware/

│   │   ├── routes/

│   │   ├── services/

│   │   ├── types/

│   │   └── index.ts

│   └── package.json

└── frontend/

&nbsp;   ├── app/

&nbsp;   │   ├── register/

&nbsp;   │   ├── login/

&nbsp;   │   ├── lobby/

&nbsp;   │   └── game/

&nbsp;   ├── components/

&nbsp;   ├── lib/

&nbsp;   └── package.json

```



\## 🔧 Known Issues



\- \[ ] Page reload redirects to lobby (in progress)

\- \[ ] Layout optimization for different screen sizes

\- \[ ] Move history formatting





