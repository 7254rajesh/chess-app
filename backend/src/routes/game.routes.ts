import { Router } from 'express';
import { prisma } from '../index';
import { gameService } from '../services/game.service';

const router = Router();

// GET /api/games/:gameId - Get game state
router.get('/:gameId', async (req, res) => {
  try {
    const { gameId } = req.params;

    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        whitePlayer: { select: { id: true, username: true } },
        blackPlayer: { select: { id: true, username: true } },
        winner: { select: { id: true, username: true } }
      }
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    // Load chess instance if game is active
    if (game.status === 'ACTIVE') {
      await gameService.loadGame(gameId);
    }

    res.json({
      gameId: game.id,
      status: game.status,
      result: game.result,
      currentFen: game.currentFen,
      pgn: game.pgn,
      whitePlayer: game.whitePlayer,
      blackPlayer: game.blackPlayer,
      winner: game.winner,
      moveCount: game.moveCount,
      drawOfferedBy: game.drawOfferedBy
    });

  } catch (error) {
    console.error('Error fetching game:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;