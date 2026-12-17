$("#f").onsubmit = async e => {
  e.preventDefault();
  try { await API.login($("#phone").value.trim(), $("#password").value); location.href = "orders.html"; }
  catch (err) { $("#error").textContent = err.message; }
};
