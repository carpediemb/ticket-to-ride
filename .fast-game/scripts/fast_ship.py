#!/usr/bin/env python3
"""All-in-one fast deploy, local Playwright smoke QA, and jengames.com/fast/ publisher.

Subcommands:
  deploy    Deploy a zero-build ES module Cloudflare Worker (+ optional Durable Object)
            directly via the Cloudflare API and enable workers.dev.
  smoke     Run fast local Chromium smoke + 1-turn playtest (desktop & mobile; plus
            2-tab Host + QR Join WebSocket verification when --multiplayer is set)
            and capture screenshots for visual inspection.
  publish   Convert 16:9 cover image to 800x450 WebP, upload to jengames KV, backup
            fast_games, update fast_games, and verify HTTP 200 integrity with auto-rollback.

Exit code 0 = PASS, Exit code 1 = FAIL.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

CLOUDFLARE_ACC_ID = "3ab8ba861c376f301ac4445ff0777f62"
CLOUDFLARE_SUBDOMAIN = "carpediem007"
JENGAMES_KV_NS_ID = "90500e69ef034733bc0810c559c3db79"


def _cf_token() -> str:
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if not token:
        print(json.dumps({"pass": False, "error": "CLOUDFLARE_API_TOKEN is not set."}, indent=2))
        sys.exit(1)
    return token


def _print_result(passed: bool, details: dict) -> int:
    print(json.dumps({"pass": passed, **details}, indent=2))
    return 0 if passed else 1


def _http_status(url: str, timeout: int = 15) -> int:
    req = urllib.request.Request(url, method="GET", headers={"User-Agent": "fast-game-ship/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except Exception:
        return 0


def _cf_api_json(method: str, path: str, body: bytes | None = None, content_type: str | None = None) -> tuple[int, dict]:
    url = f"https://api.cloudflare.com/client/v4{path}"
    headers = {"Authorization": f"Bearer {_cf_token()}"}
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw.strip().startswith("{") else {"raw": raw}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw": raw}
        return exc.code, parsed


def _encode_multipart(parts: list[tuple[str, str | None, str, bytes]]) -> tuple[bytes, str]:
    boundary = f"----FastGameBoundary{uuid.uuid4().hex}"
    chunks: list[bytes] = []
    for name, filename, content_type, data in parts:
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        disp = f'Content-Disposition: form-data; name="{name}"'
        if filename is not None:
            disp += f'; filename="{filename}"'
        chunks.append(f"{disp}\r\n".encode("utf-8"))
        chunks.append(f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"))
        chunks.append(data)
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _module_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in (".js", ".mjs"):
        return "application/javascript+module"
    if ext in (".html", ".htm", ".css", ".txt", ".svg"):
        return "text/plain"
    if ext == ".json":
        return "application/json"
    return "application/octet-stream"


def cmd_deploy(args: argparse.Namespace) -> int:
    entry = Path(args.entry)
    if not entry.exists():
        return _print_result(False, {"cmd": "deploy", "error": f"Entry file not found: {entry}"})

    name = args.name.strip().lower()
    if not re.match(r"^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", name):
        return _print_result(False, {"cmd": "deploy", "error": f"Invalid worker name: {name!r}"})

    # Check if worker already exists (to avoid re-sending new_sqlite_classes migration on updates)
    existing_status, _ = _cf_api_json("GET", f"/accounts/{CLOUDFLARE_ACC_ID}/workers/scripts/{name}/settings")
    worker_exists = existing_status == 200

    main_name = entry.name
    metadata: dict = {
        "main_module": main_name,
        "compatibility_date": args.compat_date,
        "bindings": [],
    }

    if args.do_class:
        metadata["bindings"].append(
            {
                "type": "durable_object_namespace",
                "name": args.do_binding,
                "class_name": args.do_class,
            }
        )
        if (not worker_exists) or args.force_migrate:
            metadata["migrations"] = {
                "new_tag": "v1",
                "new_sqlite_classes": [args.do_class],
            }

    parts: list[tuple[str, str | None, str, bytes]] = [
        ("metadata", None, "application/json", json.dumps(metadata).encode("utf-8")),
        (main_name, main_name, _module_mime(entry), entry.read_bytes()),
    ]

    for extra in args.extra_module or []:
        p = Path(extra)
        if not p.exists():
            return _print_result(False, {"cmd": "deploy", "error": f"Extra module not found: {p}"})
        mod_name = p.name
        parts.append((mod_name, mod_name, _module_mime(p), p.read_bytes()))

    body, ct = _encode_multipart(parts)
    status, resp = _cf_api_json("PUT", f"/accounts/{CLOUDFLARE_ACC_ID}/workers/scripts/{name}", body=body, content_type=ct)
    if status >= 400 or not resp.get("success", False):
        return _print_result(False, {"cmd": "deploy", "http_status": status, "errors": resp.get("errors", resp)})

    # Ensure workers.dev subdomain is enabled
    sub_body = json.dumps({"enabled": True}).encode("utf-8")
    sub_status, sub_resp = _cf_api_json(
        "POST",
        f"/accounts/{CLOUDFLARE_ACC_ID}/workers/scripts/{name}/subdomain",
        body=sub_body,
        content_type="application/json",
    )

    live_url = f"https://{name}.{CLOUDFLARE_SUBDOMAIN}.workers.dev"

    # Wait briefly for edge propagation
    http_code = 0
    for _ in range(8):
        http_code = _http_status(live_url, timeout=10)
        if http_code == 200:
            break
        time.sleep(1.5)

    return _print_result(
        http_code == 200,
        {
            "cmd": "deploy",
            "worker": name,
            "url": live_url,
            "worker_existed": worker_exists,
            "subdomain_status": sub_status,
            "subdomain_ok": bool(sub_resp.get("success", True)) if isinstance(sub_resp, dict) else True,
            "live_http_status": http_code,
        },
    )


def cmd_smoke(args: argparse.Namespace) -> int:
    from playwright.sync_api import sync_playwright

    url = args.url.rstrip("/")
    shots_dir = Path(args.screenshots_dir)
    shots_dir.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    failures: list[str] = []
    screenshots: list[str] = []
    room_code: str | None = None
    qr_detected = False
    multiplayer_synced = False
    turn_tested = False

    def attach_listeners(page, label: str) -> None:
        page.on("console", lambda m: console_errors.append(f"[{label}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(f"[{label}] {e}"))
        page.on("requestfailed", lambda r: failed_requests.append(f"[{label}] {r.method} {r.url} ({r.failure})"))
        page.on(
            "response",
            lambda r: failed_requests.append(f"[{label}] HTTP {r.status} {r.url}")
            if r.status >= 400 and not r.url.endswith("/favicon.ico")
            else None,
        )

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # 1. Desktop & Mobile Home Smoke + Overflow Check
        for label, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
            ctx = browser.new_context(viewport=vp)
            page = ctx.new_page()
            attach_listeners(page, f"{label}-home")

            resp = page.goto(url, wait_until="networkidle", timeout=30000)
            status = resp.status if resp else 0
            page.wait_for_timeout(700)
            if status != 200:
                failures.append(f"{label}: HTTP status {status} (expected 200)")

            body_len = page.evaluate("() => (document.body?.innerText || '').trim().length")
            has_canvas = page.evaluate("() => !!document.querySelector('canvas, svg')")
            if body_len < 15 and not has_canvas:
                failures.append(f"{label}: Page appears blank (text length={body_len}, no canvas/svg).")

            overflow_x = page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
            if overflow_x > 4:
                failures.append(f"{label}: Horizontal overflow detected ({overflow_x}px > 4px).")

            shot = shots_dir / f"{label}-home.png"
            page.screenshot(path=str(shot), full_page=False)
            screenshots.append(str(shot))
            ctx.close()

        # 2. Interactive Playtest (Multiplayer 2-tab Host+Join OR Solo 1-turn)
        if args.multiplayer:
            host_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            host_page = host_ctx.new_page()
            attach_listeners(host_page, "host")
            host_page.goto(url, wait_until="networkidle", timeout=30000)
            host_page.wait_for_timeout(500)

            host_btn = host_page.locator(
                '[data-testid="host-game-btn"], button:has-text("Host"), button:has-text("Create Room"), button:has-text("Create Game")'
            ).first
            if host_btn.count() > 0:
                host_btn.click(timeout=5000)
                host_page.wait_for_timeout(1400)
            else:
                failures.append("multiplayer: Could not find Host Game button ([data-testid='host-game-btn']).")

            code_el = host_page.locator('[data-testid="room-code"]').first
            if code_el.count() > 0:
                room_code = re.sub(r"[^A-Z0-9]", "", (code_el.inner_text() or "").upper())[:8]
            else:
                m = re.search(r"\b(?:ROOM|CODE)\s*[:#-]?\s*([A-Z0-9]{4,6})\b", host_page.inner_text("body"), re.I)
                if m:
                    room_code = m.group(1).upper()

            qr_el = host_page.locator(
                '[data-testid="room-qr"], svg[aria-label*="qr" i], canvas[aria-label*="qr" i], img[alt*="qr" i]'
            ).first
            qr_detected = qr_el.count() > 0
            if not room_code:
                failures.append("multiplayer: Could not detect room code on host lobby.")
            if not qr_detected:
                failures.append("multiplayer: Could not detect QR code element on host lobby.")

            if room_code:
                join_ctx = browser.new_context(viewport={"width": 390, "height": 844})
                join_page = join_ctx.new_page()
                attach_listeners(join_page, "player2")
                join_page.goto(f"{url}/?room={room_code}", wait_until="networkidle", timeout=30000)
                join_page.wait_for_timeout(700)

                code_input = join_page.locator('[data-testid="join-code-input"]').first
                if code_input.count() > 0 and not (code_input.input_value() or "").strip():
                    code_input.fill(room_code)

                name_input = join_page.locator('[data-testid="player-name-input"], input[placeholder*="name" i]').first
                if name_input.count() > 0:
                    name_input.fill("Alex")

                join_btn = join_page.locator('[data-testid="join-submit-btn"], button:has-text("Join")').first
                if join_btn.count() > 0:
                    join_btn.click(timeout=5000)
                    join_page.wait_for_timeout(1400)
                    host_page.wait_for_timeout(800)
                else:
                    failures.append("multiplayer: Could not find Join submit button.")

                host_text = host_page.inner_text("body")
                multiplayer_synced = "Alex" in host_text
                if not multiplayer_synced:
                    failures.append("multiplayer: Joined player 'Alex' did not appear on Host lobby (WebSocket sync failed).")

                # Try adding bot if needed, then starting match
                start_btn = host_page.locator('[data-testid="start-game-btn"], button:has-text("Start Game"), button:has-text("Start")').first
                if start_btn.count() > 0:
                    if start_btn.is_disabled():
                        add_bot = host_page.locator('[data-testid="add-bot-btn"], button:has-text("Add Bot")').first
                        if add_bot.count() > 0:
                            add_bot.click(timeout=3000)
                            host_page.wait_for_timeout(700)
                    if not start_btn.is_disabled():
                        start_btn.click(timeout=5000)
                        host_page.wait_for_timeout(1200)
                        join_page.wait_for_timeout(600)
                        turn_tested = True

                # Optional primary action click on either host or player2
                for pg in (host_page, join_page):
                    act = pg.locator('[data-testid="primary-action"]').first
                    if act.count() > 0 and act.is_visible() and not act.is_disabled():
                        act.click(timeout=3000)
                        pg.wait_for_timeout(600)
                        break

                # Check overflow on active gameplay screens
                for lbl, pg in (("desktop-play", host_page), ("mobile-play", join_page)):
                    ov = pg.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
                    if ov > 4:
                        failures.append(f"{lbl}: Horizontal overflow during gameplay ({ov}px > 4px).")
                    shot = shots_dir / f"{lbl}.png"
                    pg.screenshot(path=str(shot), full_page=False)
                    screenshots.append(str(shot))
                join_ctx.close()
            host_ctx.close()
        else:
            # Solo / single-device 1-turn check on desktop + mobile
            for label, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
                ctx = browser.new_context(viewport=vp)
                page = ctx.new_page()
                attach_listeners(page, f"{label}-play")
                page.goto(url, wait_until="networkidle", timeout=30000)
                page.wait_for_timeout(500)

                start_btn = page.locator(
                    '[data-testid="start-game-btn"], [data-testid="play-btn"], button:has-text("Play"), button:has-text("Start"), button:has-text("Deal"), button:has-text("New Game")'
                ).first
                if start_btn.count() > 0 and start_btn.is_visible() and not start_btn.is_disabled():
                    start_btn.click(timeout=5000)
                    page.wait_for_timeout(800)
                    turn_tested = True

                act = page.locator('[data-testid="primary-action"]').first
                if act.count() > 0 and act.is_visible() and not act.is_disabled():
                    act.click(timeout=4000)
                    page.wait_for_timeout(600)
                    turn_tested = True

                ov = page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)")
                if ov > 4:
                    failures.append(f"{label}-play: Horizontal overflow during gameplay ({ov}px > 4px).")

                shot = shots_dir / f"{label}-play.png"
                page.screenshot(path=str(shot), full_page=False)
                screenshots.append(str(shot))
                ctx.close()

        browser.close()

    if console_errors:
        failures.append(f"{len(console_errors)} console error(s).")
    if page_errors:
        failures.append(f"{len(page_errors)} uncaught page error(s).")
    if failed_requests:
        failures.append(f"{len(failed_requests)} failed network/WebSocket request(s).")

    return _print_result(
        len(failures) == 0,
        {
            "cmd": "smoke",
            "url": url,
            "multiplayer": args.multiplayer,
            "room_code": room_code,
            "qr_detected": qr_detected,
            "multiplayer_synced": multiplayer_synced,
            "turn_tested": turn_tested,
            "screenshots": screenshots,
            "console_errors": console_errors[:10],
            "page_errors": page_errors[:10],
            "failed_requests": failed_requests[:10],
            "failures": failures,
        },
    )


def _kv_value_url(key: str) -> str:
    encoded = urllib.parse.quote(key, safe="")
    return (
        f"https://api.cloudflare.com/client/v4/accounts/{CLOUDFLARE_ACC_ID}"
        f"/storage/kv/namespaces/{JENGAMES_KV_NS_ID}/values/{encoded}"
    )


def _convert_cover_to_webp(src_path: Path, out_path: Path) -> None:
    from PIL import Image, ImageOps

    with Image.open(src_path) as img:
        rgb = img.convert("RGB")
        fitted = ImageOps.fit(rgb, (800, 450), method=Image.Resampling.LANCZOS)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        fitted.save(out_path, format="WEBP", quality=88, method=6)


def cmd_publish(args: argparse.Namespace) -> int:
    token = _cf_token()
    game_id = args.id.strip().lower()
    cover_src = Path(args.cover_image)
    if not cover_src.exists():
        return _print_result(False, {"cmd": "publish", "error": f"Cover image not found: {cover_src}"})

    # 1. Convert & upload 800x450 WebP cover image
    webp_path = Path(f"/tmp/cover-{game_id}.webp")
    _convert_cover_to_webp(cover_src, webp_path)

    asset_key = f"asset:cover-{game_id}.webp"
    put_img = urllib.request.Request(
        _kv_value_url(asset_key),
        data=webp_path.read_bytes(),
        method="PUT",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "image/webp"},
    )
    with urllib.request.urlopen(put_img, timeout=30) as resp:
        img_res = json.loads(resp.read().decode("utf-8"))
        if not img_res.get("success", False):
            return _print_result(False, {"cmd": "publish", "error": "Failed to upload cover image", "details": img_res})

    # 2. Backup existing fast_games KV
    get_kv = urllib.request.Request(
        _kv_value_url("fast_games"),
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(get_kv, timeout=20) as resp:
            prev_games = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            prev_games = []
        else:
            return _print_result(False, {"cmd": "publish", "error": f"KV read fast_games HTTP {exc.code}"})

    if not isinstance(prev_games, list):
        return _print_result(False, {"cmd": "publish", "error": "fast_games KV value is not a JSON array."})

    backup_path = Path(args.backup)
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    backup_bytes = (json.dumps(prev_games, indent=2) + "\n").encode("utf-8")
    backup_path.write_bytes(backup_bytes)

    # 3. Prepend / update entry in fast_games
    player_counts = [x.strip() for x in args.player_counts.split(",") if x.strip()]
    tags = [x.strip() for x in (args.tags or "").split(",") if x.strip()]
    entry: dict = {
        "id": game_id,
        "title": args.title,
        "url": args.url.rstrip("/"),
        "description": args.description,
        "category": args.category,
        "players": args.players,
        "playerCounts": player_counts,
        "addedDate": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
        "coverImage": f"/assets/cover-{game_id}.webp",
        "accent": args.accent,
    }
    if tags:
        entry["tags"] = tags
    if args.repo_url:
        entry["repoUrl"] = args.repo_url

    updated_games = [entry] + [g for g in prev_games if not (isinstance(g, dict) and g.get("id") == game_id)]

    put_kv = urllib.request.Request(
        _kv_value_url("fast_games"),
        data=(json.dumps(updated_games, indent=2) + "\n").encode("utf-8"),
        method="PUT",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(put_kv, timeout=20) as resp:
        kv_res = json.loads(resp.read().decode("utf-8"))
        if not kv_res.get("success", False):
            return _print_result(False, {"cmd": "publish", "error": "Failed to update fast_games KV", "details": kv_res})

    # 4. Verify live integrity (with brief retry for KV propagation) & rollback on failure
    failures: list[str] = []
    live_games: list = []
    for _ in range(5):
        try:
            req = urllib.request.Request(
                "https://jengames.com/fast/games.json",
                headers={"User-Agent": "fast-game-ship/1.0", "Cache-Control": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                live_games = json.loads(resp.read().decode("utf-8"))
            if any(isinstance(g, dict) and g.get("id") == game_id for g in live_games):
                break
        except Exception:
            pass
        time.sleep(1.5)

    prev_ids = {g.get("id") for g in prev_games if isinstance(g, dict) and g.get("id")}
    live_ids = {g.get("id") for g in live_games if isinstance(g, dict) and g.get("id")}
    dropped = sorted(prev_ids - live_ids)
    if dropped:
        failures.append(f"Dropped existing fast_games entries: {dropped}")
    if game_id not in live_ids:
        failures.append(f"Game id {game_id!r} not visible in live https://jengames.com/fast/games.json")

    for label, check_url in (
        ("game_url", entry["url"]),
        ("cover_image", f"https://jengames.com{entry['coverImage']}"),
        ("fast_page", "https://jengames.com/fast/"),
    ):
        st = _http_status(check_url)
        if st != 200:
            failures.append(f"{label} ({check_url}) returned HTTP {st} (expected 200)")

    rolled_back = False
    if failures:
        rb = urllib.request.Request(
            _kv_value_url("fast_games"),
            data=backup_bytes,
            method="PUT",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(rb, timeout=20):
                rolled_back = True
        except Exception:
            pass

    return _print_result(
        len(failures) == 0,
        {
            "cmd": "publish",
            "id": game_id,
            "fast_url": "https://jengames.com/fast/",
            "game_url": entry["url"],
            "cover_url": f"https://jengames.com{entry['coverImage']}",
            "total_fast_games": len(live_games),
            "rolled_back": rolled_back,
            "failures": failures,
        },
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Fast Game one-command deploy, smoke QA & jengames.com/fast/ publish")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_dep = sub.add_parser("deploy")
    p_dep.add_argument("--name", required=True, help="Cloudflare Worker slug (kebab-case)")
    p_dep.add_argument("--entry", required=True, help="Main Worker JS entry file")
    p_dep.add_argument("--extra-module", action="append", default=[], help="Additional ES module files imported by entry")
    p_dep.add_argument("--do-class", default="", help="Durable Object class name (e.g. GameRoom)")
    p_dep.add_argument("--do-binding", default="GAME_ROOM", help="Durable Object binding name")
    p_dep.add_argument("--compat-date", default="2026-10-01")
    p_dep.add_argument("--force-migrate", action="store_true")

    p_smk = sub.add_parser("smoke")
    p_smk.add_argument("--url", required=True)
    p_smk.add_argument("--screenshots-dir", required=True)
    p_smk.add_argument("--multiplayer", action="store_true")

    p_pub = sub.add_parser("publish")
    p_pub.add_argument("--id", required=True)
    p_pub.add_argument("--title", required=True)
    p_pub.add_argument("--url", required=True)
    p_pub.add_argument("--description", required=True)
    p_pub.add_argument("--category", required=True)
    p_pub.add_argument("--players", required=True)
    p_pub.add_argument("--player-counts", required=True, help='Comma-separated subset of 1,2,3+ (e.g. "1,2,3+")')
    p_pub.add_argument("--cover-image", required=True, help="Path to generated 16:9 image")
    p_pub.add_argument("--accent", default="#1B5E46")
    p_pub.add_argument("--tags", default="")
    p_pub.add_argument("--repo-url", default="")
    p_pub.add_argument("--backup", default="/tmp/fast-games-backup.json")

    args = parser.parse_args()
    if args.cmd == "deploy":
        return cmd_deploy(args)
    if args.cmd == "smoke":
        return cmd_smoke(args)
    if args.cmd == "publish":
        return cmd_publish(args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
