adminNav("orders");

let currentFilter = "all";
let latestOrders = [];
let lastHtml = "";

function actions(o) {
  const a = [], f = o.has_file, s = o.status;
  if (s === "NEEDS_APPROVAL") {
    if (f) a.push(["approve", o.paid ? "Approve" : "Cash received, print"]);
    a.push(o.paid ? ["refund", "Refund"] : ["cancel", "Cancel"]);
  }
  if (s === "NEEDS_REVIEW") {
    if (f) a.push(["reprint", "Reprint"]);
    a.push(["ready", "It printed fine"]);
    a.push(o.paid ? ["refund", "Refund"] : ["cancel", "Cancel"]);
  }
  if (s === "SENT_TO_PRINTER") {
    a.push(["collected", "Collected"]);
    if (f) a.push(["reprint", "Reprint"]);
    if (o.paid) a.push(["refund", "Refund"]);
  }
  if (s === "COLLECTED" && f) a.push(["reprint", "Reprint"]);
  if (s === "QUEUED" && o.paid) a.push(["refund", "Refund"]);
  if (f && ["NEEDS_REVIEW", "SENT_TO_PRINTER", "COLLECTED", "QUEUED"].includes(s)) a.push(["browser", "Browser print"]);
  const html = a.map(([k, t]) =>
    `<button class="sm ${k === "refund" || k === "cancel" ? "danger" : k === "browser" ? "ghost" : ""}" data-id="${esc(o.id)}" data-act="${k}">${t}</button>`).join("");
  return html + (f ? "" : ` <span class="muted small">file deleted</span>`);
}

function matchesFilter(o, filter) {
  if (filter === "action") return o.status === "NEEDS_APPROVAL" || o.status === "NEEDS_REVIEW";
  if (filter === "active") return o.status === "QUEUED" || o.status === "PRINTING" || o.status === "PENDING_PAYMENT";
  if (filter === "done") return o.status === "SENT_TO_PRINTER" || o.status === "COLLECTED";
  return true;
}

function render(orders) {
  const actionCount = orders.filter(o => matchesFilter(o, "action")).length;
  const activeCount = orders.filter(o => matchesFilter(o, "active")).length;
  const doneCount = orders.filter(o => matchesFilter(o, "done")).length;
  const paidTotal = orders.filter(o => o.paid && o.status !== "REFUNDED" && o.status !== "CANCELLED").reduce((sum, o) => sum + (o.amount || 0), 0);

  $("#kpi-action").textContent = actionCount;
  $("#kpi-queue").textContent = orders.filter(o => o.status === "QUEUED" || o.status === "PRINTING").length;
  $("#kpi-done").textContent = doneCount;
  $("#kpi-total").textContent = rupees(paidTotal);
  $("#kpi-count").textContent = `${orders.length} ${orders.length === 1 ? "order" : "orders"} listed`;

  $("#c-all").textContent = orders.length;
  $("#c-action").textContent = actionCount;
  $("#c-active").textContent = activeCount;
  $("#c-done").textContent = doneCount;

  const visible = orders.filter(o => matchesFilter(o, currentFilter));
  const isEmpty = visible.length === 0;
  $("#empty").classList.toggle("hide", !isEmpty);
  if (isEmpty) {
    $("#empty-title").textContent = orders.length === 0 ? "No orders yet" : "No orders in this filter";
    $("#empty-sub").textContent = orders.length === 0
      ? "Share or scan your shop QR code to receive your first print job."
      : "Switch tabs above to view other orders.";
  }

  const html = visible.map(o => {
    const dt = new Date(o.created_at);
    const time = dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const modeLabel = o.mode === "color" ? "Colour" : "B&amp;W";
    const payBadge = o.paid
      ? '<span class="badge good">Online</span>'
      : '<span class="badge">Cash</span>';
    const docIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
    const fileName = o.file_name || (o.has_file ? "View PDF" : "");
    const fileCell = o.has_file
      ? `<a class="order-file" href="/admin/orders/${esc(o.id)}/file" target="_blank" rel="noopener" title="Open ${esc(fileName)}">${docIcon}<span>${esc(fileName)}</span></a>`
      : fileName
        ? `<span class="order-file is-deleted" title="${esc(fileName)} (file deleted)">${docIcon}<span>${esc(fileName)}</span></span>`
        : '<span class="muted">—</span>';
    return `<tr>
      <td><span class="order-job">${time}</span></td>
      <td>${fileCell}</td>
      <td><div class="order-job">${o.pages}p &times; ${o.copies} ${o.copies === 1 ? "copy" : "copies"}</div><div class="order-sub">${modeLabel}</div></td>
      <td><span class="order-job">${rupees(o.amount)}</span></td>
      <td>${payBadge}</td>
      <td>${badge(o.status)}</td>
      <td class="actions-cell">${actions(o)}</td>
    </tr>`;
  }).join("");

  if (html !== lastHtml) {
    $("#rows").innerHTML = lastHtml = html;
  }
}

async function refresh() {
  latestOrders = await API.orders();
  render(latestOrders);
  $("#updated-at").textContent = `Updated ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

async function checkSetupStatus() {
  try {
    const s = await API.me();
    $("#agent-warn").classList.toggle("hide", Boolean(s.agent_online));

    const subWarn = $("#sub-warn");
    const subIcon = $("#sub-warn-icon");
    if (!s.can_accept_prints) {
      subWarn.className = "status-tile bad";
      subIcon.className = "kpi-icon bad";
      $("#sub-warn-title").textContent = "Free trial ended — Subscription required";
      $("#sub-warn-sub").textContent = `All ${s.free_prints_limit || 10} free prints used. Customers cannot send PDFs or print until you subscribe (from ₹99/month).`;
      $("#sub-warn-link").textContent = "Subscribe now";
      $("#sub-warn-link").className = "btn sm";
    } else if (!s.subscription_active) {
      const rem = s.free_prints_remaining ?? 0;
      subWarn.className = "status-tile";
      subIcon.className = "kpi-icon warn";
      $("#sub-warn-title").textContent = `Free Trial: ${rem} of ${s.free_prints_limit || 10} free prints remaining`;
      $("#sub-warn-sub").textContent = "Choose a plan (₹99/mo, ₹549/6 mo, ₹999/yr) anytime to keep printing uninterrupted.";
      $("#sub-warn-link").textContent = "View plans";
      $("#sub-warn-link").className = "btn sm ghost";
    } else {
      subWarn.className = "status-tile hide";
    }

    const sw = $("#setup-warn");
    if (!s.rates_set) {
      $("#setup-warn-title").textContent = "Print pricing not configured";
      $("#setup-warn-sub").textContent = "Set your B&W and colour per-page rates to finish shop setup.";
      $("#setup-warn-link").textContent = "Set pricing";
      $("#setup-warn-link").href = "pricing.html";
      sw.classList.remove("hide");
    } else if (!s.payments) {
      $("#setup-warn-title").textContent = "Razorpay authorization incomplete";
      $("#setup-warn-sub").textContent = "Authorize your shop's Razorpay account so customers can pay online via UPI & cards.";
      $("#setup-warn-link").textContent = "Authorize Razorpay";
      $("#setup-warn-link").href = "payments.html";
      sw.classList.remove("hide");
    } else {
      sw.classList.add("hide");
    }
  } catch {}
}

async function browserPrint(id) {
  const r = await fetch(`/admin/orders/${id}/file`);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail || "Could not load file");
  const url = URL.createObjectURL(await r.blob());
  const frame = document.createElement("iframe");
  Object.assign(frame.style, { position: "fixed", width: "0", height: "0", border: "0" });
  frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  frame.src = url;
  document.body.appendChild(frame);
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 300000);
}

$("#filters").onclick = e => {
  const tab = e.target.closest("button[data-filter]");
  if (!tab) return;
  currentFilter = tab.dataset.filter;
  document.querySelectorAll("#filters .filter-tab").forEach(b => b.classList.toggle("active", b === tab));
  lastHtml = "";
  render(latestOrders);
};

$("#rows").onclick = async e => {
  const b = e.target.closest("button[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  if (act === "refund" && !confirm("Refund this order?")) return;
  if (act === "reprint" && !confirm("Check the printer first: this prints the whole job again. Continue?")) return;
  try { await (act === "browser" ? browserPrint(b.dataset.id) : API.orderAction(b.dataset.id, act)); } catch (err) { alert(err.message); }
  refresh();
};

refresh();
checkSetupStatus();
setInterval(refresh, 3000);
setInterval(checkSetupStatus, 15000);
