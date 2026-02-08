import { Server as SocketServer, Socket } from "socket.io";
import { Server as HTTPServer } from "http";
import jwt from "jsonwebtoken";
import { JWTPayload } from "../types/auth.types";
import { gameService } from "./game.service";
import { prisma } from "../index";
import {
  ServerToClientEvents,
  ClientToServerEvents,
  SocketData,
} from "../types/socket.types";

const JWT_SECRET =
  process.env.JWT_SECRET || "fallback-secret-change-in-production";

// Queue for players looking for a game
const waitingQueue: Array<{
  userId: string;
  username: string;
  socketId: string;
}> = [];

export const initializeSocket = (httpServer: HTTPServer) => {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: "http://localhost:3000",
      credentials: true,
    },
  });

  // Authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;

    console.log("🔐 Socket authentication attempt:", {
      socketId: socket.id,
      hasToken: !!token,
      token: token ? token.substring(0, 20) + "..." : "none"
    });

    if (!token) {
      console.log("❌ No token provided");
      return next(new Error("Authentication error: No token provided"));
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
      socket.data.userId = decoded.userId;
      socket.data.username = decoded.username;
      console.log("✅ Authenticated:", decoded.username);
      next();
    } catch (error) {
      console.log("❌ Token Verification Failed:", error);
      next(new Error("Authentication error: Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`✅ User connected: ${socket.data.username} (${socket.id})`);

    // Handle finding a game
    socket.on("findGame", async () => {
      const userId = socket.data.userId;
      const username = socket.data.username;

      console.log(`🔍 ${username} is looking for a game...`);

      // Check if already in queue
      const alreadyInQueue = waitingQueue.find((p) => p.userId === userId);
      if (alreadyInQueue) {
        console.log(`⚠️  ${username} already in queue`);
        return;
      }

      // Check if there's someone waiting
      if (waitingQueue.length > 0) {
        // Match with first player in queue
        const opponent = waitingQueue.shift()!;

        // Randomly assign colors
        const isCurrentPlayerWhite = Math.random() > 0.5;
        const whitePlayerId = isCurrentPlayerWhite ? userId : opponent.userId;
        const blackPlayerId = isCurrentPlayerWhite ? opponent.userId : userId;

        console.log(`🎮 Matched: ${username} vs ${opponent.username}`);

        try {
          // Create game in database
          const game = await gameService.createGame(
            whitePlayerId,
            blackPlayerId,
          );

          // Get opponent socket
          const opponentSocket = io.sockets.sockets.get(opponent.socketId);

          if (!opponentSocket) {
            console.log("⚠️  Opponent disconnected, re-queue current player");
            waitingQueue.push({ userId, username, socketId: socket.id });
            return;
          }

          // Join both players to game room
          socket.join(`game-${game.id}`);
          opponentSocket.join(`game-${game.id}`);

          // Notify current player
          socket.emit("gameStarted", {
            gameId: game.id,
            yourColor: isCurrentPlayerWhite ? "white" : "black",
            opponent: {
              id: opponent.userId,
              username: opponent.username,
            },
          });

          // Notify opponent
          opponentSocket.emit("gameStarted", {
            gameId: game.id,
            yourColor: isCurrentPlayerWhite ? "black" : "white",
            opponent: {
              id: userId,
              username: username,
            },
          });

          console.log(`✅ Game ${game.id} started!`);
        } catch (error) {
          console.error("Error creating game:", error);
          socket.emit("error", { message: "Failed to create game" });
        }
      } else {
        // Add to queue
        waitingQueue.push({
          userId,
          username,
          socketId: socket.id,
        });
        console.log(
          `⏳ ${username} added to queue (${waitingQueue.length} waiting)`,
        );
      }
    });

    // Handle canceling queue
    socket.on("cancelQueue", () => {
      const index = waitingQueue.findIndex(
        (p) => p.userId === socket.data.userId,
      );
      if (index !== -1) {
        waitingQueue.splice(index, 1);
        console.log(`❌ ${socket.data.username} left queue`);
      }
    });

    // Handle making a move
    socket.on("makeMove", async (data) => {
      const { gameId, from, to, promotion } = data;
      const userId = socket.data.userId;

      console.log(`🎯 Move attempt: ${socket.data.username} - ${from} to ${to}`);

      try {
        // Load game from database
        const game = await prisma.game.findUnique({
          where: { id: gameId },
          include: {
            whitePlayer: { select: { id: true, username: true } },
            blackPlayer: { select: { id: true, username: true } }
          }
        });

        if (!game) {
          socket.emit("error", { message: "Game not found" });
          return;
        }

        // Verify player is in this game
        if (game.whitePlayerId !== userId && game.blackPlayerId !== userId) {
          socket.emit("error", { message: "You are not in this game" });
          return;
        }

        // Make the move
        const result = await gameService.makeMove(gameId, from, to, promotion);

        // Broadcast move to both players
        io.to(`game-${gameId}`).emit("moveMade", {
          move: result.move,
          fen: result.fen,
          currentTurn: result.move.color === "w" ? "black" : "white",
          pgn: result.pgn
        });

        console.log(`✅ Move made: ${result.move.san}`);

        // Check for game over
        if (result.isCheckmate) {
          const winnerId = result.move.color === "w" ? game.whitePlayerId : game.blackPlayerId;
          const winner = result.move.color === "w" ? game.whitePlayer : game.blackPlayer;
          
          await gameService.endGame(gameId, "CHECKMATE", winnerId);
          
          io.to(`game-${gameId}`).emit("gameOver", {
            result: "checkmate",
            winner: {
              id: winner.id,
              username: winner.username,
              color: result.move.color === "w" ? "white" : "black"
            },
            finalFen: result.fen,
            pgn: result.pgn
          });
          
          console.log(`🏆 Checkmate! ${winner.username} wins`);
        } else if (result.isStalemate) {
          await gameService.endGame(gameId, "STALEMATE");
          
          io.to(`game-${gameId}`).emit("gameOver", {
            result: "stalemate",
            finalFen: result.fen,
            pgn: result.pgn
          });
          
          console.log("🤝 Stalemate - Draw");
        } else if (result.isDraw) {
          await gameService.endGame(gameId, "DRAW_INSUFFICIENT");
          
          io.to(`game-${gameId}`).emit("gameOver", {
            result: "draw",
            finalFen: result.fen,
            pgn: result.pgn
          });
          
          console.log("🤝 Draw by insufficient material");
        }

      } catch (error) {
        console.error("Move error:", error);
        socket.emit("error", { 
          message: error instanceof Error ? error.message : "Invalid move" 
        });
      }
    });

    // Handle resignation
    socket.on("resign", async () => {
      const userId = socket.data.userId;
      const username = socket.data.username;

      // Find active game for this user
      const game = await prisma.game.findFirst({
        where: {
          OR: [
            { whitePlayerId: userId },
            { blackPlayerId: userId }
          ],
          status: "ACTIVE"
        },
        include: {
          whitePlayer: { select: { id: true, username: true } },
          blackPlayer: { select: { id: true, username: true } }
        }
      });

      if (!game) {
        socket.emit("error", { message: "No active game found" });
        return;
      }

      // Determine winner (opponent)
      const winnerId = game.whitePlayerId === userId ? game.blackPlayerId : game.whitePlayerId;
      const winner = game.whitePlayerId === userId ? game.blackPlayer : game.whitePlayer;
      const resignedColor = game.whitePlayerId === userId ? "white" : "black";

      await gameService.endGame(game.id, "RESIGNATION", winnerId);

      const chess = gameService.getChessInstance(game.id);

      io.to(`game-${game.id}`).emit("gameOver", {
        result: "resignation",
        winner: {
          id: winner.id,
          username: winner.username,
          color: resignedColor === "white" ? "black" : "white"
        },
        finalFen: chess?.fen() || game.currentFen,
        pgn: chess?.pgn() || game.pgn
      });

      console.log(`🏳️ ${username} resigned. ${winner.username} wins!`);
    });

    // Handle draw offer
    socket.on("offerDraw", async () => {
      const userId = socket.data.userId;
      const username = socket.data.username;

      const game = await prisma.game.findFirst({
        where: {
          OR: [
            { whitePlayerId: userId },
            { blackPlayerId: userId }
          ],
          status: "ACTIVE"
        }
      });

      if (!game) {
        socket.emit("error", { message: "No active game found" });
        return;
      }

      // Update game with draw offer
      await prisma.game.update({
        where: { id: game.id },
        data: {
          drawOfferedBy: userId,
          drawOfferedAt: new Date()
        }
      });

      // Notify opponent
      socket.to(`game-${game.id}`).emit("drawOffered", { from: username });
      
      console.log(`🤝 ${username} offered a draw`);
    });

    // Handle draw acceptance
    socket.on("acceptDraw", async () => {
      const userId = socket.data.userId;

      const game = await prisma.game.findFirst({
        where: {
          OR: [
            { whitePlayerId: userId },
            { blackPlayerId: userId }
          ],
          status: "ACTIVE",
          drawOfferedBy: { not: null }
        }
      });

      if (!game || !game.drawOfferedBy) {
        socket.emit("error", { message: "No draw offer found" });
        return;
      }

      // Can't accept your own draw offer
      if (game.drawOfferedBy === userId) {
        socket.emit("error", { message: "Cannot accept your own draw offer" });
        return;
      }

      await gameService.endGame(game.id, "DRAW_AGREEMENT");

      const chess = gameService.getChessInstance(game.id);

      io.to(`game-${game.id}`).emit("gameOver", {
        result: "draw_agreement",
        finalFen: chess?.fen() || game.currentFen,
        pgn: chess?.pgn() || game.pgn
      });

      console.log("🤝 Draw accepted by mutual agreement");
    });

    // Handle draw decline
    socket.on("declineDraw", async () => {
      const userId = socket.data.userId;

      const game = await prisma.game.findFirst({
        where: {
          OR: [
            { whitePlayerId: userId },
            { blackPlayerId: userId }
          ],
          status: "ACTIVE",
          drawOfferedBy: { not: null }
        }
      });

      if (!game) {
        return;
      }

      // Clear draw offer
      await prisma.game.update({
        where: { id: game.id },
        data: {
          drawOfferedBy: null,
          drawOfferedAt: null
        }
      });

      // Notify the player who offered
      socket.to(`game-${game.id}`).emit("drawDeclined");
      
      console.log("❌ Draw offer declined");
    });

    // Handle disconnect
    socket.on("disconnect", () => {
      console.log(`❌ User disconnected: ${socket.data.username}`);

      // Remove from queue if waiting
      const index = waitingQueue.findIndex(
        (p) => p.userId === socket.data.userId,
      );
      if (index !== -1) {
        waitingQueue.splice(index, 1);
      }
    });
  });

  console.log("🔌 Socket.IO initialized");
  return io;
};