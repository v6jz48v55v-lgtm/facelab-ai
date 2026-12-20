const $ = (id) => document.getElementById(id);
const sourceInput = $("sourceFile"), targetInput = $("targetFile");
let sourceFile = null, targetFile = null;

function updateButton() {
  $("generate").disabled = !(sourceFile && targetFile && $("consent").checked && $("adult").checked);
}
function preview(input, img, setter) {
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
      $("status").textContent = "Kies een JPG-, PNG- of WebP-afbeelding.";
      input.value = ""; return;
    }
    if (file.size > 8 * 1024 * 1024) {
      $("status").textContent = "Afbeeldingen mogen maximaal 8 MB zijn.";
      input.value = ""; return;
    }
    setter(file);
    img.src = URL.createObjectURL(file);
    img.hidden = false;
    $("status").textContent = "Foto geselecteerd.";
    updateButton();
  });
}
preview(sourceInput, $("sourcePreview"), f => sourceFile = f);
preview(targetInput, $("targetPreview"), f => targetFile = f);
$("consent").addEventListener("change", updateButton);
$("adult").addEventListener("change", updateButton);

$("settingsOpen").addEventListener("click", () => {
  $("apiUrl").value = localStorage.getItem("facelab_api_url") || "";
  $("apiToken").value = sessionStorage.getItem("facelab_api_token") || "";
  $("settings").showModal();
});
$("saveSettings").addEventListener("click", () => {
  const url = $("apiUrl").value.trim().replace(/\/+$/,"");
  const token = $("apiToken").value.trim();
  if (!/^https:\/\//i.test(url)) {
    $("settingsStatus").textContent = "Gebruik een HTTPS-backend-URL.";
    return;
  }
  localStorage.setItem("facelab_api_url", url);
  sessionStorage.setItem("facelab_api_token", token);
  $("settingsStatus").textContent = "Instellingen bewaard voor deze browsersessie.";
});
$("passkeyInfo").addEventListener("click", () => {
  $("settingsStatus").textContent = "Face ID op het web werkt via passkeys (WebAuthn). Een server moet registratie én elke login cryptografisch controleren. Deze starter schakelt generatie niet vrij op basis van een neppe Face ID-knop.";
});

$("generate").addEventListener("click", async () => {
  if (!sourceFile || !targetFile || !$("consent").checked || !$("adult").checked) return;
  const base = localStorage.getItem("facelab_api_url");
  const token = sessionStorage.getItem("facelab_api_token");
  if (!base || !token) {
    $("status").textContent = "Open Instellingen en vul je HTTPS-backend en privé-token in.";
    $("settings").showModal(); return;
  }
  const button = $("generate");
  button.disabled = true;
  button.textContent = "Bezig met genereren…";
  $("status").textContent = "Foto's worden beveiligd verzonden naar je AI-server.";
  try {
    const body = new FormData();
    body.append("source", sourceFile);
    body.append("target", targetFile);
    body.append("consent_confirmed", "true");
    body.append("adults_only_confirmed", "true");
    const response = await fetch(`${base}/v1/face-swap`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}` },
      body
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || `Serverfout ${response.status}`);
    const blob = await (await fetch(`data:${data.mime_type};base64,${data.image_base64}`)).blob();
    const url = URL.createObjectURL(blob);
    $("resultImage").src = url;
    $("saveResult").href = url;
    $("result").hidden = false;
    $("status").textContent = "Je AI-resultaat is klaar.";
  } catch (error) {
    $("status").textContent = error.message || "Er ging iets mis.";
  } finally {
    button.innerHTML = "<span>✦</span> Genereer AI-foto";
    updateButton();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(()=>{}));
}
