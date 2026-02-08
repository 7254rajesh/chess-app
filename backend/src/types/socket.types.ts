 
export interface ServerToClientEvents {
  gameStarted: (data: GameStartedData) => void;
  moveMade: (data: MoveMadeData) => void;
  gameOver: (data: GameOverData) => void;
  opponentDisconnected: () => void;
  opponentReconnected: () => void;
  drawOffered: (data: { from: string }) => void;
  drawDeclined: () => void;
  error: (data: { message: string }) => void;
}

export interface ClientToServerEvents {
  findGame: () => void;
  cancelQueue: () => void;
  makeMove: (data: MakeMoveData) => void;
  resign: () => void;
  offerDraw: () => void;
  acceptDraw: () => void;
  declineDraw: () => void;
}

export interface GameStartedData {
  gameId: string;
  yourColor: 'white' | 'black';
  opponent: {
    id: string;
    username: string;
  };
}

export interface MakeMoveData {
  gameId: string;
  from: string;
  to: string;
  promotion?: string;
}

export interface MoveMadeData {
  move: {
    from: string;
    to: string;
    san: string;
    color: 'w' | 'b';
  };
  fen: string;
  currentTurn: 'white' | 'black';
  pgn: string;
}

export interface GameOverData {
  result: string;
  winner?: {
    id: string;
    username: string;
    color: 'white' | 'black';
  };
  finalFen: string;
  pgn: string;
}

export interface SocketData {
  userId: string;
  username: string;
}