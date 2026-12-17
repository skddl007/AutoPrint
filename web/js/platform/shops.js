API.shops().then(list => {
  $("#rows").innerHTML = list.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.phone)}</td><td>${badge(s.status)}</td>
    <td><a href="shop.html?id=${encodeURIComponent(s.id)}">Open</a></td></tr>`).join("");
}).catch(e => { $("#error").textContent = e.message; });
$("#f").onsubmit = async e => {
  e.preventDefault();
  try {
    const s = await API.addShop({ name: $("#name").value.trim(), phone: $("#phone").value.trim(), address: $("#address").value.trim() });
    try { sessionStorage.setItem("link:" + s.id, s.setup_link); } catch {}
    location.href = "shop.html?id=" + encodeURIComponent(s.id);
  } catch (err) { $("#error").textContent = err.message; }
};
