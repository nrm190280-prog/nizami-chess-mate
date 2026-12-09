#!/usr/bin/env python3
"""
Automated validator for tasks.json using python-chess.
Verifies all puzzle FENs, turn consistency, move legality, checkmate endings
for mate categories, and schema completeness. Exits non-zero on any error.
"""
import json
import sys
import chess


def validate_tasks(path: str) -> int:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)

    if not isinstance(data, list) or not data:
        print("ERROR: tasks.json must be a non-empty JSON array.")
        return 1

    errors = []
    seen_ids = set()

    for idx, t in enumerate(data):
        tid = t.get("id")
        title = t.get("title")
        if tid in seen_ids:
            errors.append(f"idx={idx}: duplicate id={tid}")
        seen_ids.add(tid)

        for key in ("id", "fen", "simpleFen", "title", "desc", "solution", "turn", "category"):
            if key not in t or t[key] is None or (isinstance(t[key], str) and key in ("fen", "solution", "turn", "category") and not t[key].strip()):
                errors.append(f"idx={idx} id={tid} title={title}: missing or empty '{key}'")

        fen = t.get("fen", "")
        if t.get("simpleFen") != fen.split()[0]:
            errors.append(f"idx={idx} id={tid} title={title}: simpleFen mismatch")

        try:
            board = chess.Board(fen)
        except Exception as exc:
            errors.append(f"idx={idx} id={tid} title={title}: invalid FEN syntax ({exc})")
            continue

        if not board.is_valid():
            errors.append(f"idx={idx} id={tid} title={title}: illegal chess position ({fen})")
            continue

        expected_turn = "w" if board.turn == chess.WHITE else "b"
        if t.get("turn") != expected_turn:
            errors.append(f"idx={idx} id={tid} title={title}: turn '{t.get('turn')}' != FEN '{expected_turn}'")
            continue

        moves = str(t.get("solution", "")).replace(",", " ").split()
        if not moves:
            errors.append(f"idx={idx} id={tid} title={title}: empty solution")
            continue

        move_failed = False
        for step, mv_str in enumerate(moves):
            try:
                mv = chess.Move.from_uci(mv_str)
            except Exception as exc:
                errors.append(f"idx={idx} id={tid} title={title}: bad UCI '{mv_str}' at step {step} ({exc})")
                move_failed = True
                break
            if mv not in board.legal_moves:
                errors.append(f"idx={idx} id={tid} title={title}: illegal move '{mv_str}' at step {step} in {board.fen()}")
                move_failed = True
                break
            board.push(mv)

        if move_failed:
            continue

        cat = str(t.get("category", ""))
        if (("mate" in cat and "stalemate" not in cat) or "sac" in cat) and not board.is_checkmate():
            errors.append(f"idx={idx} id={tid} title={title}: category '{cat}' did not end in checkmate")

    if errors:
        print(f"VALIDATION FAILED: {len(errors)} error(s) in {len(data)} tasks:")
        for e in errors[:25]:
            print("  -", e)
        return 1

    print(f"VALIDATION PASSED: {len(data)} tasks verified with 0 errors.")
    return 0


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "tasks.json"
    sys.exit(validate_tasks(target))
