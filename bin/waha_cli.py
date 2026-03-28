#!/usr/bin/env python3
import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

VERSION = "3.0.0"


def env(name: str, default: str | None = None) -> str | None:
    return os.environ.get(name, default)


def require_env(name: str) -> str:
    value = env(name)
    if not value:
        print(f"Missing required env: {name}", file=sys.stderr)
        sys.exit(2)
    return value


def default_session() -> str:
    return (
        env("WAHA_SESSION_DEFAULT")
        or env("WAHA_DEFAULT_SESSION")
        or "default"
    )


def normalize_base_url(value: str) -> str:
    return value.rstrip("/")


def waha_request(method: str, path: str, body: dict | None = None, query: dict | None = None):
    base_url = normalize_base_url(require_env("WAHA_URL"))
    api_key = require_env("WAHA_API_KEY")
    url = f"{base_url}{path}"
    if query:
      filtered = {k: v for k, v in query.items() if v is not None}
      if filtered:
        url = f"{url}?{urllib.parse.urlencode(filtered)}"
    data = None
    headers = {
        "X-Api-Key": api_key,
        "User-Agent": f"waha-cli/{VERSION}",
        "Accept": "application/json, text/plain;q=0.9, */*;q=0.8",
    }
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            payload = resp.read()
            content_type = resp.headers.get("content-type", "")
            if "application/json" in content_type:
                return json.loads(payload.decode("utf-8"))
            return payload.decode("utf-8")
    except urllib.error.HTTPError as exc:
        try:
            error_body = exc.read().decode("utf-8")
            parsed = json.loads(error_body)
            message = parsed.get("message", error_body)
        except Exception:
            message = exc.reason
        print(f"WAHA API error ({exc.code}): {message}", file=sys.stderr)
        sys.exit(1)
    except urllib.error.URLError as exc:
        print(f"WAHA API request failed: {exc.reason}", file=sys.stderr)
        sys.exit(1)


def print_json(data):
    print(json.dumps(data, indent=2, ensure_ascii=False))


def print_help():
    print(
        f"""waha-cli v{VERSION}

Usage:
  waha-cli --help
  waha-cli --version
  waha-cli <command> [options]

Session and Auth:
  waha-list-sessions
  waha-get-session --session NAME
  waha-create-session --name NAME
  waha-start-session --session NAME
  waha-stop-session --session NAME
  waha-restart-session --session NAME
  waha-delete-session --session NAME
  waha-logout-session --session NAME
  waha-get-qr-code --session NAME
  waha-request-pairing-code --session NAME --phone-number NUMBER
  waha-check-auth-status --session NAME

Chats and Messages:
  waha-get-chats [--session NAME] [--limit N] [--offset N]
  waha-get-messages --chat-id ID [--session NAME] [--limit N] [--offset N]
  waha-send-text --chat-id ID --text TEXT [--session NAME]

Optional env:
  WAHA_SESSION_DEFAULT / WAHA_DEFAULT_SESSION
Required env:
  WAHA_URL
  WAHA_API_KEY"""
    )


def add_session_arg(parser):
    parser.add_argument("--session", default=default_session())


def build_parser():
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--help", action="store_true")
    parser.add_argument("--version", action="store_true")
    parser.add_argument("command", nargs="?")
    parser.add_argument("rest", nargs=argparse.REMAINDER)
    return parser


def cmd_list_sessions(_args):
    print_json(waha_request("GET", "/api/sessions"))


def cmd_get_session(args):
    print_json(waha_request("GET", f"/api/sessions/{urllib.parse.quote(args.session, safe='')}"))


def cmd_create_session(args):
    body = {"name": args.name}
    print_json(waha_request("POST", "/api/sessions", body))


def cmd_simple_post(args, suffix):
    print_json(
        waha_request(
            "POST",
            f"/api/sessions/{urllib.parse.quote(args.session, safe='')}/{suffix}",
        )
    )


def cmd_delete_session(args):
    waha_request("DELETE", f"/api/sessions/{urllib.parse.quote(args.session, safe='')}")
    print(f'Session "{args.session}" deleted successfully.')


def cmd_logout_session(args):
    waha_request("POST", f"/api/sessions/{urllib.parse.quote(args.session, safe='')}/logout")
    print(f'Session "{args.session}" logged out successfully.')


def cmd_get_qr_code(args):
    qr = waha_request(
        "GET",
        f"/api/{urllib.parse.quote(args.session, safe='')}/auth/qr",
        query={"format": "raw"},
    )
    if isinstance(qr, dict) and "value" in qr:
        qr = qr["value"]
    print(f'QR Code value for session "{args.session}":')
    print(qr)


def cmd_request_pairing_code(args):
    result = waha_request(
        "POST",
        f"/api/{urllib.parse.quote(args.session, safe='')}/auth/request-code",
        {"phoneNumber": args.phone_number},
    )
    code = result.get("code", "<missing>")
    print(
        f'Pairing code requested for {args.phone_number} on session "{args.session}".\n'
        f"Code: {code}\n"
        "Enter this code in WhatsApp on your phone."
    )


def cmd_check_auth_status(args):
    info = waha_request("GET", f"/api/sessions/{urllib.parse.quote(args.session, safe='')}")
    messages = {
        "STOPPED": "Session is stopped. Start it first.",
        "STARTING": "Session is starting up...",
        "SCAN_QR_CODE": "Waiting for QR code scan. Use waha-get-qr-code or waha-request-pairing-code.",
        "WORKING": "Session is authenticated and working.",
        "FAILED": "Session has failed. Try restarting or re-authenticating.",
    }
    text = [
        f"Session: {args.session}",
        f"Status: {info.get('status', 'UNKNOWN')}",
        messages.get(info.get("status"), f"Unknown status: {info.get('status')}"),
    ]
    me = info.get("me")
    if isinstance(me, dict):
        if me.get("id"):
            text.append(f"Account ID: {me['id']}")
        if me.get("pushName"):
            text.append(f"Name: {me['pushName']}")
    print("\n".join(text))


def cmd_get_chats(args):
    print_json(
        waha_request(
            "GET",
            f"/api/{urllib.parse.quote(args.session, safe='')}/chats",
            query={"limit": args.limit, "offset": args.offset},
        )
    )


def cmd_get_messages(args):
    query = {"limit": args.limit, "offset": args.offset}
    print_json(
        waha_request(
            "GET",
            f"/api/{urllib.parse.quote(args.session, safe='')}/chats/{urllib.parse.quote(args.chat_id, safe='')}/messages",
            query=query,
        )
    )


def cmd_send_text(args):
    result = waha_request(
        "POST",
        "/api/sendText",
        {"session": args.session, "chatId": args.chat_id, "text": args.text},
    )
    print(f"Message sent successfully.\nMessage ID: {result.get('id', '<missing>')}")


COMMANDS = {
    "waha-list-sessions": ("List sessions", cmd_list_sessions),
    "waha-get-session": ("Get session", cmd_get_session),
    "waha-create-session": ("Create session", cmd_create_session),
    "waha-start-session": ("Start session", lambda args: cmd_simple_post(args, "start")),
    "waha-stop-session": ("Stop session", lambda args: cmd_simple_post(args, "stop")),
    "waha-restart-session": ("Restart session", lambda args: cmd_simple_post(args, "restart")),
    "waha-delete-session": ("Delete session", cmd_delete_session),
    "waha-logout-session": ("Logout session", cmd_logout_session),
    "waha-get-qr-code": ("Get QR code", cmd_get_qr_code),
    "waha-request-pairing-code": ("Request pairing code", cmd_request_pairing_code),
    "waha-check-auth-status": ("Check auth status", cmd_check_auth_status),
    "waha-get-chats": ("Get chats", cmd_get_chats),
    "waha-list-chats": ("List chats", cmd_get_chats),
    "waha-get-messages": ("Get messages", cmd_get_messages),
    "waha-send-text": ("Send text", cmd_send_text),
}


def command_parser(command: str):
    parser = argparse.ArgumentParser(prog=f"waha-cli {command}")
    if command in {"waha-get-session", "waha-start-session", "waha-stop-session", "waha-restart-session", "waha-delete-session", "waha-logout-session", "waha-get-qr-code", "waha-check-auth-status"}:
        add_session_arg(parser)
    elif command == "waha-create-session":
        parser.add_argument("--name", required=True)
    elif command == "waha-request-pairing-code":
        add_session_arg(parser)
        parser.add_argument("--phone-number", required=True)
    elif command in {"waha-get-chats", "waha-list-chats"}:
        add_session_arg(parser)
        parser.add_argument("--limit", type=int, default=50)
        parser.add_argument("--offset", type=int, default=0)
    elif command == "waha-get-messages":
        add_session_arg(parser)
        parser.add_argument("--chat-id", required=True)
        parser.add_argument("--limit", type=int, default=20)
        parser.add_argument("--offset", type=int, default=0)
    elif command == "waha-send-text":
        add_session_arg(parser)
        parser.add_argument("--chat-id", required=True)
        parser.add_argument("--text", required=True)
    return parser


def main():
    parser = build_parser()
    args = parser.parse_args()

    if args.help or not args.command:
        print_help()
        return 0
    if args.version:
        print(VERSION)
        return 0

    command = args.command.replace("_", "-")
    handler_entry = COMMANDS.get(command)
    if handler_entry is None:
        print(f"Unknown command: {args.command}", file=sys.stderr)
        print_help()
        return 2

    cmd_parser = command_parser(command)
    cmd_args = cmd_parser.parse_args(args.rest)
    handler_entry[1](cmd_args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
