adminNav("agent");

let pair = null;

async function refresh() {
  const s = await API.me();
  const online = Boolean(s.agent_online);
  $("#status").innerHTML = `<span class="badge ${online ? "good" : "bad"}">${online ? "Online" : "Offline"}</span>`;

  const tile = $("#agent-tile");
  const icon = $("#agent-icon");
  tile.className = `status-tile ${online ? "good" : "bad"}`;
  icon.className = `kpi-icon ${online ? "good" : "bad"}`;

  if (online) {
    $("#agent-state-title").textContent = "Agent online and ready";
    $("#agent-state-sub").textContent = "Paid print jobs within your page limit will print automatically.";
  } else {
    $("#agent-state-title").textContent = "Agent offline";
    $("#agent-state-sub").textContent = "Start the Windows agent on your shop PC and select a B&W printer.";
  }

  $("#bw-printer").textContent = s.printers?.bw || "Not selected";
  $("#color-printer").textContent = s.printers?.color || "Not set";
  $("#test").textContent = s.test_printed
    ? "✅ Test page printed successfully"
    : "⬜ Test page not printed yet — run Save and test print in the agent.";
}

function tick() {
  if (!pair) return;
  const left = Math.floor((new Date(pair.expires_at) - Date.now()) / 1000);
  const active = left > 0;
  $("#code").textContent = active ? pair.code.slice(0, 4) + " " + pair.code.slice(4) : "---- ----";
  $("#copy-code").disabled = !active;
  $("#timer").textContent = active
    ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
    : "Code expired. Generate a new one.";
}

$("#gen").onclick = async () => {
  const err = $("#error");
  err.className = "msg-banner";
  err.textContent = "";
  $("#gen").disabled = true;
  try {
    pair = await API.pairingCode();
    tick();
  } catch (e) {
    err.className = "msg-banner err";
    err.textContent = e.message;
  } finally {
    $("#gen").disabled = false;
  }
};

$("#copy-code").onclick = async () => {
  if (!pair) return;
  try {
    await navigator.clipboard.writeText(pair.code);
    $("#copy-code").textContent = "Copied!";
    setTimeout(() => { $("#copy-code").textContent = "Copy code"; }, 1800);
  } catch {
    prompt("Copy pairing code:", pair.code);
  }
};

refresh();
setInterval(refresh, 5000);
setInterval(tick, 1000);
