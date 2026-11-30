import base64
import hashlib
import secrets
from typing import Literal
from urllib.parse import urlencode

import requests
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse

from app import sessions
from app.config import settings

router = APIRouter(prefix="/api/auth", dependencies=[Depends(sessions.check_origin)])
Provider = Literal["google", "github"]
PROVIDERS = {
    "github": ("https://github.com/login/oauth/authorize", "https://github.com/login/oauth/access_token",
               "https://api.github.com/user", "repo"),
    "google": ("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
               "https://openidconnect.googleapis.com/v1/userinfo", "openid profile"),
}


def credentials(provider):
    return getattr(settings, provider + "_client_id"), getattr(settings, provider + "_client_secret")


def callback(provider):
    return f"{(settings.oauth_api_origin or settings.app_origin).rstrip('/')}/api/auth/{provider}/callback"


def redirect(path):
    return RedirectResponse(settings.app_origin.rstrip("/") + path, status_code=303, headers={"Cache-Control": "no-store"})


def cookie(response, name, value, ttl, path):
    response.set_cookie(name, value, max_age=ttl, httponly=True, secure=callback("github").startswith("https://"),
                        samesite="lax", path=path)


@router.get("/session")
def current(response: Response, user=Depends(sessions.session)):
    response.headers["Cache-Control"] = "no-store"
    return {"user": {"name": user["name"], "provider": user["account"].split(":")[0]} if user else None}


@router.post("/logout")
def logout(request: Request):
    sessions.revoke(request.cookies.get(sessions.COOKIE))
    response = Response(status_code=204)
    response.delete_cookie(sessions.COOKIE, path="/api")
    return response


@router.get("/{provider}/login")
def login(provider: Provider):
    client_id, secret = credentials(provider)
    if not client_id or not secret:
        return redirect("/login?error=configuration")
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urlencode(dict(client_id=client_id, redirect_uri=callback(provider), response_type="code",
                           scope=PROVIDERS[provider][3], state=state, code_challenge=challenge, code_challenge_method="S256"))
    response = RedirectResponse(PROVIDERS[provider][0] + "?" + query, headers={"Cache-Control": "no-store"})
    cookie(response, "unfold_flow", state + "." + verifier, 600, f"/api/auth/{provider}/callback")
    return response


@router.get("/{provider}/callback")
def finish(provider: Provider, request: Request, state: str = "", code: str = ""):
    expected, _, verifier = request.cookies.get("unfold_flow", "").partition(".")
    response = redirect("/login?error=authorization")
    if code and verifier and secrets.compare_digest(state.encode(), expected.encode()):
        client_id, secret = credentials(provider)
        try:
            exchange = requests.post(PROVIDERS[provider][1], data=dict(client_id=client_id, client_secret=secret,
                redirect_uri=callback(provider), code=code, code_verifier=verifier, grant_type="authorization_code"),
                headers={"Accept": "application/json"}, timeout=15, allow_redirects=False)
            exchange.raise_for_status()
            token = exchange.json()["access_token"]
            profile = requests.get(PROVIDERS[provider][2], headers={"Authorization": f"Bearer {token}"}, timeout=15,
                                   allow_redirects=False)
            profile.raise_for_status()
            data = profile.json()
            identifier = data["id" if provider == "github" else "sub"]
            name = data.get("name") or data.get("login") or provider.title() + " user"
            sessions.revoke(request.cookies.get(sessions.COOKIE))
            value = sessions.issue(f"{provider}:{identifier}", name, token if provider == "github" else "")
            response = redirect("/dashboard")
            cookie(response, sessions.COOKIE, value, sessions.LIFETIME, "/api")
        except (requests.RequestException, KeyError, ValueError):
            pass
    response.delete_cookie("unfold_flow", path=f"/api/auth/{provider}/callback")
    return response


@router.get("/github/repositories")
def repositories(response: Response, kind: Literal["owned", "starred"], page: int = Query(1, ge=1),
                 user=Depends(sessions.session)):
    if not user or not user["account"].startswith("github:"):
        raise HTTPException(401, "Sign in with GitHub to browse repositories.")
    params = {"per_page": 100, "page": page}
    path = "starred" if kind == "starred" else "repos"
    if kind == "owned":
        params.update(affiliation="owner,collaborator,organization_member", sort="updated")
    try:
        result = requests.get(f"https://api.github.com/user/{path}", params=params,
                              headers={"Authorization": "Bearer " + user["token"]}, timeout=20)
        if result.status_code == 401:
            raise HTTPException(401, "GitHub access expired. Sign out and sign in again.")
        if result.status_code in {403, 429}:
            raise HTTPException(403, "GitHub limited access. Check your authorization or try again later.")
        result.raise_for_status()
        response.headers["Cache-Control"] = "private, no-store"
        return {"items": [{k: repo[k] for k in ("id", "full_name", "private", "language", "html_url")}
                          for repo in result.json()], "next": page + 1 if "next" in result.links else None}
    except requests.RequestException:
        raise HTTPException(502, "Could not load repositories from GitHub. Try again.") from None
