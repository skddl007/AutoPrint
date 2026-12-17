const token = location.hash.slice(1);
function show(n) {
  for (let i = 1; i <= 5; i++) $("#s" + i).classList.toggle("hide", i !== n);
  $("#step").textContent = n <= 4 ? `Step ${n} of 4` : "";
  $("#error").textContent = "";
}
const guard = fn => async e => {
  e.preventDefault();
  try { await fn(); } catch (err) { $("#error").textContent = err.message; }
};
$("#s1").onsubmit = guard(async () => { await API.acceptInvite(token, $("#password").value); history.replaceState(null, "", location.pathname); show(2); });
$("#s2").onsubmit = guard(async () => {
  await API.savePricing({ bw_rate: Math.round($("#bw").value * 100), color_rate: Math.round($("#color").value * 100) });
  show(3);
});
$("#skip").onclick = () => show(4);
show(1);
