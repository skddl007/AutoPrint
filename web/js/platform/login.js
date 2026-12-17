$("#f").onsubmit = async e => {
  e.preventDefault();
  try {
    const r = await API.login($("#phone").value.trim(), $("#password").value);
    if (r.role !== "superadmin") throw new Error("This is not an admin account");
    location.href = "shops.html";
  } catch (err) { $("#error").textContent = err.message; }
};
