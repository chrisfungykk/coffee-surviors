// Kafra Storage (warehouse) — Plaza NPC + storage window.
// Appended to the main bundle by scripts/prepare-client.py; shares module
// scope with reference/main.js, so it uses the same helpers (et, Pt, Qo,
// st, gt, ve, d, xr, Ee, Ca, jt, to, vh, Ue, ia, Ae, se).
//
// The account inventory is already shared by every character on the account.
// The warehouse is a separate long-term vault: park gear/cards you are
// keeping but not carrying in the active inventory. Deposit/withdraw go
// through the server (POST /api/storage/*); the server bumps the account
// rev and returns the fresh doc, which we apply with Qo() so the next
// PUT /api/save does not hit a 409.
const coffeeStorage = (() => {
  let charId = null;
  let onBack = null;
  let stored = []; // [{uid,kind,item,count,stored_at}]
  let capacity = 200;
  let used = 0;
  let busy = false;
  let wired = false;

  function accountId() { return se ? se.id : null; }

  function isStorable(item) {
    const def = Ae[item.itemId];
    if (!def || def.starter) return false;
    const ch = st(charId);
    if (!ch) return false;
    const equipped = new Set(Object.values(ch.equipped || {}).filter(Boolean));
    return !equipped.has(item.uid);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  }

  function gearName(item) {
    try { return to(item.itemId, vh(item.affixes)); } catch (_) { return String(item.itemId); }
  }

  function gearRow(item) {
    const q = item.quality ?? 0;
    return `<div class="cand q${q}" data-uid="${esc(item.uid)}">` +
      `<img src="${Ee(item.itemId)}" alt="">` +
      `<div class="cand-info"><b style="color:${ia(q)}">${esc(gearName(item))}</b>` +
      `<small>${esc(Ue[q] ? Ue[q].name : "")}</small></div>` +
      `<button class="ro-btn small primary" data-deposit="${esc(item.uid)}">${d("Guardar", "Store", "存入", "Guardar", "預ける")}</button>` +
      `</div>`;
  }

  function storedGearRow(entry) {
    const item = entry.item || {};
    const q = item.quality ?? 0;
    return `<div class="cand q${q}" data-uid="${esc(entry.uid)}">` +
      `<img src="${Ee(item.itemId)}" alt="">` +
      `<div class="cand-info"><b style="color:${ia(q)}">${esc(gearName(item))}</b>` +
      `<small>${esc(Ue[q] ? Ue[q].name : "")}</small></div>` +
      `<button class="ro-btn small primary" data-withdraw="${esc(entry.uid)}">${d("Sacar", "Take out", "取出", "Retirar", "取り出す")}</button>` +
      `</div>`;
  }

  function cardRow(cardId, count, action, maxCount) {
    const n = Number(cardId);
    return `<div class="cand" data-card="${n}">` +
      `<img class="cardimg" src="${Ca(n)}" alt="">` +
      `<div class="cand-info"><b>${esc(jt(n))}</b><small>×${count}</small></div>` +
      `<input type="number" class="card-count" min="1" max="${maxCount}" value="${maxCount}" aria-label="${esc(d("Cantidad", "Amount", "數量", "Quantidade", "数"))}">` +
      `<button class="ro-btn small primary" data-${action}-card="${n}">${action === "deposit" ? d("Guardar", "Store", "存入", "Guardar", "預ける") : d("Sacar", "Take out", "取出", "Retirar", "取り出す")}</button>` +
      `</div>`;
  }

  function render() {
    const acc = Pt();
    const inv = acc.inventory || [];
    const cards = acc.cards || {};
    const invGear = inv.filter(isStorable);
    const invCards = Object.entries(cards)
      .filter(([cid, n]) => Number(cid) >= 0 && n > 0)
      .sort((a, b) => Number(a[0]) - Number(b[0]));
    const storedGear = stored.filter((e) => e.kind === "gear");
    const storedCards = stored.filter((e) => e.kind === "card");

    xr("storage-cap").textContent = d(
      `Almacén: ${used}/${capacity}`,
      `Storage: ${used}/${capacity}`,
      `倉庫：${used}/${capacity}`,
      `Armazém: ${used}/${capacity}`,
      `倉庫：${used}/${capacity}`
    );
    xr("storage-inv").innerHTML =
      (invGear.map(gearRow).join("") || `<div class="empty-note">${d("No tienes nada que guardar.", "Nothing to store.", "沒有可以存入的物品。", "Nada para guardar.", "預けるものがありません。")}</div>`) +
      invCards.map(([cid, n]) => cardRow(cid, n, "deposit", n)).join("");
    xr("storage-stored").innerHTML =
      (storedGear.map(storedGearRow).join("") || "") +
      storedCards.map((e) => cardRow(e.uid.slice(5), e.count, "withdraw", e.count)).join("") ||
      `<div class="empty-note">${d("El almacén está vacío.", "The storage is empty.", "倉庫是空的。", "O armazém está vazio.", "倉庫は空です。")}</div>`;
    xr("storage-note").textContent = d(
      "El almacén es por cuenta: lo que guardes lo verás con cualquier personaje.",
      "Storage is per account: anything you store is visible on every character.",
      "倉庫是帳號共用的：存入的物品在任何角色都看得到。",
      "O armazém é por conta: o que você guardar aparece em qualquer personagem.",
      "倉庫はアカウント共通です。預けたものはどのキャラクターでも見られます。"
    );
  }

  function applyReply(r) {
    if (r && r.doc && typeof r.rev === "number" && accountId()) {
      Qo(accountId(), r.rev, r.doc);
    }
    if (r && Array.isArray(r.storage)) stored = r.storage;
    if (r && typeof r.capacity === "number") capacity = r.capacity;
    if (r && typeof r.used === "number") used = r.used;
    render();
  }

  async function refresh() {
    if (!accountId() || (se && se.guest)) {
      xr("storage-inv").innerHTML = `<div class="empty-note">${d("El almacén necesita una cuenta.", "Storage needs an account.", "倉庫需要帳號。", "O armazém precisa de uma conta.", "倉庫にはアカウントが必要です。")}</div>`;
      xr("storage-stored").innerHTML = "";
      xr("storage-cap").textContent = "";
      return;
    }
    try {
      const r = await et("POST", "storage/list", {});
      stored = r.storage || [];
      capacity = r.capacity ?? 200;
      used = r.used ?? stored.length;
      render();
    } catch (_) {
      xr("storage-note").textContent = d(
        "El servidor no responde: el almacén no está disponible ahora mismo.",
        "The server is not responding: storage is unavailable right now.",
        "伺服器沒有回應：倉庫暫時無法使用。",
        "O servidor não responde: o armazém está indisponível agora.",
        "サーバーが応答しません。倉庫は現在利用できません。"
      );
    }
  }

  async function deposit(uid) {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "storage/deposit", { uid });
      applyReply(r);
    } catch (e) {
      xr("storage-note").textContent = d(
        "No se pudo guardar: " + (e && e.code ? e.code : ""),
        "Could not store: " + (e && e.code ? e.code : ""),
        "無法存入：" + (e && e.code ? e.code : ""),
        "Não foi possível guardar: " + (e && e.code ? e.code : ""),
        "預けられませんでした：" + (e && e.code ? e.code : "")
      );
    } finally { busy = false; }
  }

  async function withdraw(uid) {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "storage/withdraw", { uid });
      applyReply(r);
    } catch (e) {
      xr("storage-note").textContent = d(
        "No se pudo sacar: " + (e && e.code ? e.code : ""),
        "Could not take out: " + (e && e.code ? e.code : ""),
        "無法取出：" + (e && e.code ? e.code : ""),
        "Não foi possível retirar: " + (e && e.code ? e.code : ""),
        "取り出せませんでした：" + (e && e.code ? e.code : "")
      );
    } finally { busy = false; }
  }

  async function depositCard(cardId, count) {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "storage/deposit", { card: cardId, count });
      applyReply(r);
    } catch (e) {
      xr("storage-note").textContent = d(
        "No se pudo guardar: " + (e && e.code ? e.code : ""),
        "Could not store: " + (e && e.code ? e.code : ""),
        "無法存入：" + (e && e.code ? e.code : ""),
        "Não foi possível guardar: " + (e && e.code ? e.code : ""),
        "預けられませんでした：" + (e && e.code ? e.code : "")
      );
    } finally { busy = false; }
  }

  async function withdrawCard(cardId, count) {
    if (busy) return;
    busy = true;
    try {
      const r = await et("POST", "storage/withdraw", { card: cardId, count });
      applyReply(r);
    } catch (e) {
      xr("storage-note").textContent = d(
        "No se pudo sacar: " + (e && e.code ? e.code : ""),
        "Could not take out: " + (e && e.code ? e.code : ""),
        "無法取出：" + (e && e.code ? e.code : ""),
        "Não foi possível retirar: " + (e && e.code ? e.code : ""),
        "取り出せませんでした：" + (e && e.code ? e.code : "")
      );
    } finally { busy = false; }
  }

  function cardCountFrom(btn) {
    const row = btn.closest("[data-card]");
    const input = row ? row.querySelector(".card-count") : null;
    const v = input ? parseInt(input.value, 10) : 1;
    return Number.isFinite(v) && v > 0 ? v : 1;
  }

  function wire() {
    if (wired) return;
    wired = true;
    xr("storage-close").onclick = () => close();
    xr("storage-inv").addEventListener("click", (e) => {
      const dep = e.target.closest("[data-deposit]");
      if (dep) return void deposit(dep.dataset.deposit);
      const depCard = e.target.closest("[data-deposit-card]");
      if (depCard) return void depositCard(Number(depCard.dataset.depositCard), cardCountFrom(depCard));
    });
    xr("storage-stored").addEventListener("click", (e) => {
      const wd = e.target.closest("[data-withdraw]");
      if (wd) return void withdraw(wd.dataset.withdraw);
      const wdCard = e.target.closest("[data-withdraw-card]");
      if (wdCard) return void withdrawCard(Number(wdCard.dataset.withdrawCard), cardCountFrom(wdCard));
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !xr("storage").classList.contains("hidden")) close();
    });
  }

  function open(a, back) {
    charId = a;
    onBack = back || null;
    wire();
    gt("storage");
    refresh();
  }

  function close() {
    ve("storage");
    const back = onBack;
    onBack = null;
    if (back) back();
  }

  return { open, close, refresh };
})();
