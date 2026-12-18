import os, secrets, io
from typing import Annotated
from fastapi import FastAPI, UploadFile, File, Form, Header, HTTPException
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from PIL import Image

app = FastAPI(title="FaceLab AI private web API")
MAX_BYTES = 8 * 1024 * 1024
ALLOWED = {"image/jpeg", "image/png", "image/webp"}

def auth(header: str | None):
    expected = os.getenv("FACELAB_API_TOKEN", "")
    supplied = header[7:] if header and header.startswith("Bearer ") else ""
    if not expected or not secrets.compare_digest(expected, supplied):
        raise HTTPException(401, "Ongeldige privétoegang.")

def validate(data: bytes):
    if not data or len(data) > MAX_BYTES:
        raise HTTPException(413, "Afbeelding ontbreekt of is groter dan 8 MB.")
    try:
        im = Image.open(io.BytesIO(data))
        im.verify()
        im = Image.open(io.BytesIO(data))
        if im.width > 6000 or im.height > 6000:
            raise HTTPException(413, "Afbeelding heeft te hoge afmetingen.")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "Ongeldige afbeelding.")

@app.get("/health")
def health():
    return {"ok": True, "service": "FaceLab AI"}

@app.post("/v1/face-swap")
async def face_swap(
    source: Annotated[UploadFile, File()],
    target: Annotated[UploadFile, File()],
    consent_confirmed: Annotated[bool, Form()],
    adults_only_confirmed: Annotated[bool, Form()],
    authorization: str | None = Header(default=None)
):
    auth(authorization)
    if not consent_confirmed or not adults_only_confirmed:
        raise HTTPException(403, "Toestemming van alle betrokken volwassenen is vereist.")
    for item in (source, target):
        if item.content_type not in ALLOWED:
            raise HTTPException(415, "Gebruik JPEG, PNG of WebP.")
    source_data = await source.read(MAX_BYTES + 1)
    target_data = await target.read(MAX_BYTES + 1)
    validate(source_data)
    validate(target_data)

    # Intentionally fail closed. Add a reviewed provider adapter here only
    # after checking model capabilities, licence, retention, and API schema.
    if os.getenv("AI_PROVIDER_ENABLED", "false").lower() != "true":
        raise HTTPException(
            503,
            "Cloud-AI-provider is nog niet gekoppeld. De app en beveiligde upload-API zijn klaar voor integratie."
        )
    raise HTTPException(501, "Provider-adapter ontbreekt. Schakel geen generaties in zonder een geteste integratie.")


# Serve the installable PWA from the same HTTPS origin as the API.
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="pwa")
