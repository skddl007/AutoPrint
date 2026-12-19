$("#f").onsubmit = async e => {
  e.preventDefault();
  const err = $("#error");
  const btn = $("#submit-btn");
  err.textContent = "";

  const password = $("#password").value;
  if (password !== $("#confirm").value) {
    err.textContent = "Passwords do not match";
    return;
  }

  btn.disabled = true;
  try {
    await API.register({
      name: $("#name").value.trim(),
      phone: $("#phone").value.trim(),
      address: $("#address").value.trim(),
      password,
    });
    location.href = "/setup.html?step=2";
  } catch (ex) {
    err.textContent = ex.message;
    btn.disabled = false;
  }
};
