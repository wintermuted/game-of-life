import type * as React from 'react';
import { useRef } from 'react';
import { AccountBoardError, type AccountBoardSnapshot } from '@game-of-life/api';
import { useAccountBoards } from './playground/useAccountBoards';
import { AccountBoardsPanel } from './playground/AccountBoardsPanel';
import { useBoardNotifications } from './playground/useBoardNotifications';
import { usePlaygroundBoard } from './playground/usePlaygroundBoard';
import { usePlaygroundMetadata } from './playground/usePlaygroundMetadata';
import { useSimulationPlayback } from './playground/useSimulationPlayback';
import { usePlaygroundRules } from './playground/usePlaygroundRules';
import { useBoardEditing } from './playground/useBoardEditing';
import { useStampEditing } from './playground/useStampEditing';
import { useBoardPersistence } from './playground/useBoardPersistence';
import { useBoardSocial } from './playground/useBoardSocial';
import { useBoardPresentation } from './playground/useBoardPresentation';
import { usePlaygroundShortcuts } from './playground/usePlaygroundShortcuts';
import { useBoardTransitions } from './playground/useBoardTransitions';
import { useBoardDiagnostics } from './playground/useBoardDiagnostics';
import { PlaygroundHeader } from './playground/PlaygroundHeader';
import { PlaygroundInfoPanel } from './playground/PlaygroundInfoPanel';
import { PlaygroundBoard } from './playground/PlaygroundBoard';
import { DiagnosticsPanel } from './playground/DiagnosticsPanel';
import { PlaygroundToast } from './playground/PlaygroundToast';
import { PlaygroundConfirmDialogs } from './playground/PlaygroundConfirmDialogs';
import { BoardNameDialog } from './playground/BoardNameDialog';
import { BoardDetailsDialog } from './playground/BoardDetailsDialog';
import { InsertPatternDialog } from './playground/InsertPatternDialog';
import { BoardPopularityDialog } from './playground/BoardPopularityDialog';

function Home(): React.JSX.Element {
  const notifications = useBoardNotifications();
  const board = usePlaygroundBoard();
  const accountBoards = useAccountBoards();
  const accountBoard = accountBoards.editorRecord;
  const metadata = usePlaygroundMetadata({ board, accountBoard });
  const playback = useSimulationPlayback({ board, metadata, notifications });
  const ruleActions = usePlaygroundRules({ board, metadata, notifications });
  const social = useBoardSocial({ metadata, notifications });
  const persistence = useBoardPersistence({
    board,
    metadata,
    social,
    notifications,
    accountBoard: Boolean(accountBoard),
  });
  const presentation = useBoardPresentation({ notifications });
  const editing = useBoardEditing({ board, metadata, playback, presentation, notifications });
  const transitions = useBoardTransitions({ board, metadata, playback, editing, notifications });
  const stamp = useStampEditing({
    board,
    metadata,
    playback,
    editing,
    presentation,
    transitions,
    notifications,
  });
  usePlaygroundShortcuts({ board, playback, editing, stamp, transitions, notifications });
  const diagnostics = useBoardDiagnostics({ board, metadata });
  const liveBoard = useRef(board);
  liveBoard.current = board;
  function snapshot(): Omit<AccountBoardSnapshot, 'title'> {
    const current = liveBoard.current;
    return {
      grid: current.getGame().getStatus(),
      rules: current.rules,
      rulesLocked: current.isRulesLocked,
    };
  }
  async function loadAccountBoard(id: string): Promise<void> {
    const before = JSON.stringify(snapshot());
    await accountBoards.load(id, (record) => {
      if (before !== JSON.stringify(snapshot())) throw new AccountBoardError('editor_changed');
      playback.stopGame(false);
      playback.resetBoardStateOverlayState();
      editing.resetEditingHistory();
      board.updateRules(structuredClone(record.rules));
      board.setIsRulesLocked(record.rulesLocked);
      board.replacePattern(structuredClone(record.grid));
      board.setIsEditMode(true);
      // Account records are loaded explicitly, never auto-loaded or mixed into local source IDs.
      window.history.replaceState({}, '', '/play?mode=edit');
    });
  }
  return (
    <div className="App">
      <AccountBoardsPanel storage={accountBoards} snapshot={snapshot} onLoad={loadAccountBoard} />
      {!accountBoard && (
        <PlaygroundHeader
          board={board}
          metadata={metadata}
          persistence={persistence}
          social={social}
          diagnostics={diagnostics}
        />
      )}

      <div className="wm-sidebar-layout wm-sidebar-layout-stretch playground-content-row">
        <PlaygroundInfoPanel
          accountBoard={Boolean(accountBoard)}
          board={board}
          metadata={metadata}
          playback={playback}
          ruleActions={ruleActions}
          persistence={persistence}
          social={social}
          presentation={presentation}
        />

        <PlaygroundBoard
          board={board}
          metadata={metadata}
          playback={playback}
          editing={editing}
          stamp={stamp}
          presentation={presentation}
          transitions={transitions}
        />
        <DiagnosticsPanel
          board={board}
          playback={playback}
          editing={editing}
          stamp={stamp}
          presentation={presentation}
          diagnostics={diagnostics}
        />
      </div>

      <PlaygroundToast notifications={notifications} presentation={presentation} />

      <PlaygroundConfirmDialogs
        metadata={metadata}
        ruleActions={ruleActions}
        social={social}
        transitions={transitions}
      />

      <BoardNameDialog persistence={persistence} />

      <BoardDetailsDialog metadata={metadata} persistence={persistence} />

      <InsertPatternDialog stamp={stamp} presentation={presentation} />

      <BoardPopularityDialog
        metadata={metadata}
        persistence={persistence}
        social={social}
        presentation={presentation}
      />
    </div>
  );
}
export default Home;
