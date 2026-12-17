adminNav("pricing");

function updatePreview() {
  const bw = parseFloat($("#bw").value) || 0;
  const color = parseFloat($("#color").value) || 0;
  const max = parseInt($("#max").value, 10) || 0;
  $("#prev-bw1").textContent = "₹" + bw.toFixed(2);
  $("#prev-bw10").textContent = "₹" + (bw * 10).toFixed(2);
  $("#prev-col3").textContent = "₹" + (color * 3).toFixed(2);
  $("#prev-max").textContent = max > 0 ? `${max} ${max === 1 ? "page" : "pages"}` : "—";
}

API.me().then(s => {
  $("#bw").value = s.bw_rate / 100;
  $("#color").value = s.color_rate / 100;
  $("#max").value = s.auto_print_max_pages;
  $("#rate-status").className = `badge ${s.rates_set ? "good" : "warn"}`;
  $("#rate-status").textContent = s.rates_set ? "Rates configured" : "Rates not saved yet";
  updatePreview();
});

["bw", "color", "max"].forEach(id => {
  $("#" + id).addEventListener("input", () => {
    $("#msg").className = "msg-banner";
    $("#msg").textContent = "";
    updatePreview();
  });
});

$("#f").onsubmit = async e => {
  e.preventDefault();
  const btn = $("#save-btn");
  const msg = $("#msg");
  btn.disabled = true;
  msg.className = "msg-banner";
  try {
    await API.savePricing({
      bw_rate: Math.round($("#bw").value * 100),
      color_rate: Math.round($("#color").value * 100),
      auto_print_max_pages: parseInt($("#max").value, 10)
    });
    msg.className = "msg-banner ok";
    msg.textContent = "Pricing saved. New customer orders will use these rates.";
    $("#rate-status").className = "badge good";
    $("#rate-status").textContent = "Rates configured";
  } catch (err) {
    msg.className = "msg-banner err";
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};
