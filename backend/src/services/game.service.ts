import { Chess } from "chess.js";
import { prisma } from "../index";

// In-memory storage for active games
const activeGames = new Map<string, Chess>();

export const gameService = {
  // Create a new game
  createGame: async (whitePlayerId: string, blackPlayerId: string) => {
    const chess = new Chess();

    const game = await prisma.game.create({
      data: {
        whitePlayerId,
        blackPlayerId,
        status: "ACTIVE",
        currentFen: chess.fen(),
        pgn: "",
        moveCount: 0,
        startedAt: new Date(),
      },
      include: {
        whitePlayer: {
          select: { id: true, username: true },
        },
        blackPlayer: {
          select: { id: true, username: true },
        },
      },
    });

    // Store chess instance in memory
    activeGames.set(game.id, chess);

    return game;
  },

  // Get chess instance for a game
  getChessInstance: (gameId: string): Chess | undefined => {
    return activeGames.get(gameId);
  },

  // Load game from database and create chess instance
  loadGame: async (gameId: string): Promise<Chess | null> => {
    // Check if already in memory
    if (activeGames.has(gameId)) {
      return activeGames.get(gameId)!;
    }

    // Load from database
    const game = await prisma.game.findUnique({
      where: { id: gameId },
    });

    if (!game || game.status !== "ACTIVE") {
      return null;
    }

    // Create chess instance from FEN
    const chess = new Chess(game.currentFen);
    activeGames.set(gameId, chess);

    return chess;
  },

  // Make a move
  makeMove: async (
    gameId: string,
    from: string,
    to: string,
    promotion?: string,
  ) => {
    console.log(`Making move: ${from} to ${to}, promotion: ${promotion}`);

    const chess = activeGames.get(gameId);
    if (!chess) {
      console.error(`Chess instance not found for game ${gameId}`);
      throw new Error("Game not found in memory");
    }

    console.log("Current FEN before move:", chess.fen());

    // Attempt move
    try {
      const move = chess.move({ from, to, promotion });

      if (!move) {
        console.error("Move returned null - invalid move");
        throw new Error("Invalid move");
      }

      console.log("Move successful:", move);

      // Update database
      const game = await prisma.game.update({
  where: { id: gameId },
  data: {
    currentFen: chess.fen(),
    pgn: chess.history().join(' '),
    moveCount: { increment: 1 }
  }
});

      console.log("Database updated, new FEN:", chess.fen());

      return {
        move: {
          from: move.from,
          to: move.to,
          san: move.san,
          color: move.color,
        },
        fen: chess.fen(),
        pgn: chess.history().join(" "), // Just get move list
        isCheckmate: chess.isCheckmate(),
        isStalemate: chess.isStalemate(),
        isDraw: chess.isDraw(),
        isCheck: chess.isCheck(),
      };
    } catch (error) {
      console.error("Error making move:", error);
      throw error;
    }
  },

  // End game
  endGame: async (gameId: string, result: string, winnerId?: string) => {
    const chess = activeGames.get(gameId);

    await prisma.game.update({
      where: { id: gameId },
      data: {
        status: "COMPLETED",
        result: result as any,
        winnerId: winnerId || null,
        endedAt: new Date(),
        pgn: chess?.pgn() || "",
      },
    });

    // Remove from active games
    activeGames.delete(gameId);
  },

  // Clean up game from memory
  removeGame: (gameId: string) => {
    activeGames.delete(gameId);
  },
};
