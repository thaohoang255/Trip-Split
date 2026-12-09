"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, BookmarkSimple, CaretDown, CaretRight, Check, CheckCircle, Copy, DotsThree, DownloadSimple, GearSix, HandCoins, House, Plus, QrCode, Question, ShareNetwork, Trash, WarningCircle, X } from "@phosphor-icons/react";
import { supabase } from "../../../lib/supabase";
import { toVND, computeBalances, fmt, settleDebts } from "../../../lib/money";
import { fmtK, formatAmountInput, parseAmount } from "../../../lib/amount";
import { useWide } from "../../../lib/useWide";
import { COLORS, CTL, CARD_TONAL } from "../../../lib/colors";
import ModalFocus from "../../../components/ModalFocus";
import Tip from "../../../components/Tip";

// ============================================================
// TRANG CHUYẾN ĐI — /trip/[code]
// Mọi thao tác đọc/ghi đều đi qua các hàm RPC trong Supabase,
// và đều phải trình đúng mã chuyến (code) lấy từ URL.
// ============================================================

// Bảng màu "Tangerine": một màu nhấn cam, đỏ = phải trả, xanh lá = được nhận lại, còn lại xám ấm.
// Bí danh cho bảng màu dùng chung (lib/colors.js). Không thêm mã màu mới ở đây.
const C = {
  ink: COLORS.ink,
  teal: COLORS.ink,          // viền focus của ô nhập
  tealDark: COLORS.ink,
  coral: COLORS.action,      // chỉ nút hành động chính, tab đang chọn, khoản đang sửa (chữ trắng)
  accText: COLORS.actionText,// chữ cam trên nền cam nhạt
  sand: COLORS.tag,
  tagText: COLORS.tagText,
  paper: COLORS.paper,
  line: COLORS.line,
  fill: COLORS.fill,
  selected: COLORS.selected,
  attention: COLORS.attention,
  sun: COLORS.action,        // máy bay ở logo
  warn: COLORS.warn,
  purple: COLORS.ink,        // màu chữ của khoản trả nợ
  text2: COLORS.text2,
  tealText: COLORS.getText,  // chữ "nhận lại", "đã trả"
  done: COLORS.done,         // nền thẻ đã chuyển xong / cân bằng
  orangeText: COLORS.oweText,// chữ "phải trả"
};


// Chữ "TRIPSPLIT" trên header, cùng kiểu với trang chủ (chữ hoa giãn rộng, mờ nhẹ).
// marginRight -3 bù khoảng giãn chữ thừa sau chữ cuối, để logo canh giữa đúng trên máy tính.
const BRAND_TEXT = { fontSize: "0.75rem", letterSpacing: 3, fontWeight: 600, opacity: 0.75, textTransform: "uppercase", marginRight: -3 };

export default function TripPage() {
  const params = useParams();
  const wide = useWide();
  const code = params.code; // mã bí mật lấy từ URL

  // ---- Dữ liệu chuyến đi tải từ Supabase ----
  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [rates, setRates] = useState({ VND: 1 });
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false); // đang lưu gì đó

  const [tab, setTab] = useState("expenses");
  const [settingsOpen, setSettingsOpen] = useState(false); // modal Cài đặt
  const [helpOpen, setHelpOpen] = useState(false);         // modal Trợ giúp (hướng dẫn dùng app)
  const [tripNameInput, setTripNameInput] = useState("");   // ô sửa tên chuyến trong modal
  const [tripNameSaved, setTripNameSaved] = useState(false);
  const [memberModal, setMemberModal] = useState(null); // null | { mode: "add" } | { mode: "rename", id, oldName }
  const [memberNameInput, setMemberNameInput] = useState("");
  const [memberBusy, setMemberBusy] = useState(false);
  const [ratesDraft, setRatesDraft] = useState(null); // tỉ giá đang sửa, chưa lưu (null = không sửa gì)
  const [copied, setCopied] = useState(false);
  const [session, setSession] = useState(null); // đăng nhập hay chưa
  const [saved, setSaved] = useState(false);    // chuyến này đã lưu vào tài khoản chưa
  const [qrView, setQrView] = useState(null); // member id đang xem QR phóng to
  const [editingItin, setEditingItin] = useState(false);
  const [itinInput, setItinInput] = useState("");

  // "Bạn là ai": nhớ trên từng máy, theo từng chuyến
  const [meId, setMeId] = useState(null);
  const [meChecked, setMeChecked] = useState(false); // đã đọc bộ nhớ máy chưa
  const [askWho, setAskWho] = useState(false);       // hiện hộp "Bạn là ai trong chuyến này?"
  const [showTips, setShowTips] = useState(false);   // thẻ "Cách dùng"
  const [toast, setToast] = useState(null);          // { text, detail, kind }
  const toastTimer = useRef(null);
  const matrixHeadRef = useRef(null); // hàng tên dính của Bảng chia, cuộn ngang theo bảng
  const [formError, setFormError] = useState("");    // nhắc khi bấm Lưu mà còn thiếu
  const [deleteTarget, setDeleteTarget] = useState(null); // khoản đang chờ xác nhận xóa
  const [deleting, setDeleting] = useState(false);
  const [loginPrompt, setLoginPrompt] = useState(false);  // giải thích trước khi sang Google
  const [qrBusyId, setQrBusyId] = useState(null);    // thành viên đang tải ảnh QR

  // State thêm tiền tệ mới
  const [newCur, setNewCur] = useState("");
  const [newRate, setNewRate] = useState("");
  const [curError, setCurError] = useState("");

  // State form nhập (khoản chi / chuyển tiền)
  const [fType, setFType] = useState("expense");
  const [fName, setFName] = useState("");
  const [fPayer, setFPayer] = useState("");
  const [fReceiver, setFReceiver] = useState("");
  const [fAmount, setFAmount] = useState("");
  const [fCurrency, setFCurrency] = useState("VND");
  const [fParts, setFParts] = useState([]);
  const [fPrepaid, setFPrepaid] = useState(false);
  const [editingId, setEditingId] = useState(null); // id khoản đang sửa (null = đang thêm mới)
  const [sheetOpen, setSheetOpen] = useState(false); // tấm nhập khoản trượt từ dưới lên
  const [menuOpen, setMenuOpen] = useState(false);   // menu ··· (Cài đặt, Lưu chuyến, Trợ giúp)
  const [pay, setPay] = useState(null);              // màn hình chuyển tiền: { fromId, toId, amount }
  const [payBusy, setPayBusy] = useState(false);
  const [amtCopied, setAmtCopied] = useState(false);
  const [showMatrix, setShowMatrix] = useState(false); // Bảng chia từng khoản (mở trong Ai trả ai)
  const menuFirstRef = useRef(null);
  const menuBtnRef = useRef(null);
  // Số tài khoản ngân hàng của từng người (bảng members, đọc qua RPC get_member_banks)
  const [banks, setBanks] = useState({});            // { [memberId]: { bank_name, bank_account, bank_holder } }
  const [bankEdit, setBankEdit] = useState(null);    // thành viên đang sửa số tài khoản
  const [bankDraft, setBankDraft] = useState({ name: "", acc: "", holder: "" });
  const [bankBusy, setBankBusy] = useState(false);
  const [accCopied, setAccCopied] = useState(false);
  const [showPayQr, setShowPayQr] = useState(false);
  const [justPaid, setJustPaid] = useState(null); // vừa đánh dấu đã chuyển: { fromId, toId, amount, entryId } để hiện thẻ "Đã chuyển xong" + Hoàn tác đến khi tải lại trang
  const [detailsOpen, setDetailsOpen] = useState(false); // Ai trả ai trên điện thoại: phần "Xem chi tiết" (nhớ trên máy) // màn hình chuyển tiền: có số tài khoản thì mã QR thu gọn

  // ---- Tải toàn bộ dữ liệu chuyến (gọi RPC get_trip_data) ----
  const loadedOnce = useRef(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_trip_data", { p_code: code });
    setLoading(false);
    if (error || !data) {
      // Chỉ lần tải đầu mới là "không tìm thấy". Lần tải lại mà lỗi (mạng chập chờn)
      // thì giữ nguyên dữ liệu đang xem và báo nhẹ, không thay cả trang.
      if (!loadedOnce.current) setNotFound(true);
      else {
        if (error) console.error(error);
        setToast({ text: "Chưa tải lại được dữ liệu mới. Kiểm tra mạng rồi thử lại.", kind: "error", detail: "" });
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 6500);
      }
      return;
    }
    loadedOnce.current = true;
    try {
      const recent = JSON.parse(localStorage.getItem("tripsplit_recent") || "[]").filter((x) => x.code !== code);
      recent.unshift({ code, at: new Date().toISOString() });
      localStorage.setItem("tripsplit_recent", JSON.stringify(recent.slice(0, 20)));
    } catch {}
    setTrip(data.trip);
    setMembers(data.members);
    setEntries(data.entries);
    setRates(data.trip.rates);
    setRatesDraft(null);
    // Số tài khoản: chưa chạy SQL thêm cột thì RPC báo lỗi, app vẫn chạy bình thường, chỉ ẩn phần này
    supabase.rpc("get_member_banks", { p_code: code }).then(({ data: rows, error: bErr }) => {
      if (!bErr && Array.isArray(rows)) setBanks(Object.fromEntries(rows.map((r) => [String(r.member_id), r])));
    });
  }, [code]);

  useEffect(() => { load(); }, [load]);

  // Quay lại app (vd đang ở Zalo rồi mở lại tab) thì tải lại, để thấy khoản bạn bè vừa nhập
  useEffect(() => {
    function onVisible() { if (document.visibilityState === "visible") load(); }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  // Theo dõi trạng thái đăng nhập (để hiện nút Lưu chuyến)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Đã đăng nhập: kiểm tra trạng thái lưu + hoàn tất "lưu đang chờ"
  // (trường hợp bấm Lưu chuyến TRƯỚC khi đăng nhập -> app ghi nhớ ý định,
  //  đăng nhập xong quay lại đây thì tự lưu nốt, khỏi bắt bấm lần 2)
  useEffect(() => {
    if (!session) { setSaved(false); return; }

    const pending = localStorage.getItem("tripsplit_pending_save");
    if (pending === code) {
      localStorage.removeItem("tripsplit_pending_save");
      supabase.rpc("save_trip_to_account", { p_code: code }).then(() => setSaved(true));
      return;
    }

    supabase.rpc("is_trip_saved", { p_code: code }).then(({ data }) => setSaved(!!data));
  }, [session, code]);

  // Lần đầu danh sách thành viên về tới nơi: đọc "tôi là ai" đã nhớ trên máy,
  // điền sẵn người trả = tôi, rồi quyết định có hỏi "Bạn là ai?" và hiện thẻ cách dùng không.
  // "Chia cho ai" được chọn sẵn cả nhóm mỗi lần mở tấm nhập (xem openAdd).
  useEffect(() => {
    if (members.length === 0 || meChecked) return;
    let stored = null;
    let tipsDone = null;
    try {
      stored = localStorage.getItem(`tripsplit_me_${code}`);
      tipsDone = localStorage.getItem(`tripsplit_tips_${code}`);
      if (localStorage.getItem("tripsplit_details") === "1") setDetailsOpen(true);
    } catch {}
    const found = members.find((m) => m.id === stored);
    if (found) setMeId(found.id);
    else if (stored !== "skip") setAskWho(true);
    const start = found || members[0];
    setFPayer(start.id);
    setFParts(members.map((m) => m.id));
    setFReceiver((members.find((m) => m.id !== start.id) || start).id);
    setShowTips(tipsDone !== "done");
    setMeChecked(true);
  }, [members, meChecked, code]);

  // Esc đóng hộp thoại trên cùng. Hộp "Bạn là ai" cố ý không đóng bằng Esc (phải chọn hoặc bấm Để sau).
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Escape") return;
      if (qrView) setQrView(null);
      else if (deleteTarget) { if (!deleting) setDeleteTarget(null); }
      else if (sheetOpen) closeSheet();
      else if (loginPrompt) setLoginPrompt(false);
      else if (memberModal) setMemberModal(null);
      else if (settingsOpen) { setSettingsOpen(false); setRatesDraft(null); setCurError(""); }
      else if (helpOpen) setHelpOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [qrView, deleteTarget, deleting, loginPrompt, memberModal, settingsOpen, sheetOpen, helpOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tấm nhập đang mở thì khóa cuộn trang phía sau; mở để thêm mới thì đưa con trỏ vào ô tên
  const sheetNameRef = useRef(null);
  useEffect(() => {
    if (!sheetOpen || wide) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!editingId) setTimeout(() => sheetNameRef.current?.focus(), 220);
    return () => { document.body.style.overflow = prev; };
  }, [sheetOpen, wide]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sửa form thì xóa lời nhắc cũ
  useEffect(() => { setFormError(""); }, [fName, fAmount, fParts, fPayer, fReceiver, fType]);

  const nameOf = (id) => members.find((m) => m.id === id)?.name || "?";
  const memberOf = (id) => members.find((m) => m.id === id);
  const me = members.find((m) => m.id === meId) || null;
  // Thành viên "tôi" luôn đứng đầu trong Tổng kết và Bảng chia
  const orderedMembers = me ? [me, ...members.filter((m) => m.id !== me.id)] : members;

  const balances = computeBalances(entries, members, rates);
  const transactions = settleDebts(balances, nameOf);

  // Bảng chi tiết CHỈ ĐỂ HIỂN THỊ: tách khoản chi thật và chuyển tiền tay đôi
  // (bộ máy tính tất toán ở trên vẫn gộp chung — toán đúng, chỉ trình bày là tách)
  const detail = {};
  members.forEach((m) => (detail[m.id] = { paidExp: 0, shareExp: 0, sent: 0, got: 0 }));
  entries.forEach((e) => {
    const vnd = toVND(e.amount, e.currency, rates);
    if (e.type === "expense") {
      if (detail[e.payer_id]) detail[e.payer_id].paidExp += vnd;
      const perHead = vnd / e.participant_ids.length;
      e.participant_ids.forEach((pid) => { if (detail[pid]) detail[pid].shareExp += perHead; });
    } else {
      if (detail[e.payer_id]) detail[e.payer_id].sent += vnd;
      if (detail[e.participant_ids[0]]) detail[e.participant_ids[0]].got += vnd;
    }
  });

  // Thẻ "Đã chuyển xong": chỉ khi người vừa trả là mình và khoản đó vẫn còn (chưa bị xóa ở chỗ khác)
  const doneShown = !!(justPaid && justPaid.fromId === meId && (!justPaid.entryId || entries.some((e) => e.id === justPaid.entryId)));
  const stillOwe = transactions.filter((t) => t.fromId === meId).length;
  // Khoản trả nợ gần nhất của mình, cho thẻ "Bạn đã cân bằng" lần sau mở lại
  const lastMinePaid = [...entries].reverse().find((e) => e.type === "transfer" && e.payer_id === meId);

  // Tổng tiền A đã trả nợ cho B (các khoản trả nợ đã ghi)
  const paidBetween = (fromId, toId) => entries.reduce((a, e) =>
    e.type === "transfer" && e.payer_id === fromId && e.participant_ids[0] === toId ? a + toVND(e.amount, e.currency, rates) : a, 0);

  const realExpenses = entries.filter((e) => e.type === "expense");
  const totalVND = realExpenses.reduce((s, e) => s + toVND(e.amount, e.currency, rates), 0);
  const prepaidList = realExpenses.filter((e) => e.prepaid);
  const prepaidTotal = prepaidList.reduce((s, e) => s + toVND(e.amount, e.currency, rates), 0);

  const paidReal = {};
  members.forEach((m) => (paidReal[m.id] = 0));
  realExpenses.forEach((e) => { if (paidReal[e.payer_id] !== undefined) paidReal[e.payer_id] += toVND(e.amount, e.currency, rates); });
  const topSpender = members.length > 0
    ? members.reduce((a, b) => (paidReal[b.id] > paidReal[a.id] ? b : a))
    : null;
  const hasTopSpender = topSpender && paidReal[topSpender.id] > 0;
  const biggestExpense = realExpenses.length > 0
    ? realExpenses.reduce((a, b) => (toVND(a.amount, a.currency, rates) > toVND(b.amount, b.currency, rates) ? a : b))
    : null;

  // ---- Các thao tác ghi vào Supabase ----

  async function addEntry() {
    const amount = parseAmount(fAmount);
    // Thiếu gì thì nói rõ, không để nút bấm mà im lặng
    if (fType === "expense" && !fName.trim()) { setFormError("Nhập tên khoản chi."); return; }
    if (!amount || amount <= 0) { setFormError("Nhập số tiền."); return; }
    if (fType === "expense" && fParts.length === 0) { setFormError("Chọn ít nhất một người để chia khoản này."); return; }
    if (fType === "transfer" && fPayer === fReceiver) { setFormError("Người trả và người nhận phải khác nhau."); return; }
    setFormError("");

    let payload;
    if (fType === "transfer") {
      payload = {
        p_type: "transfer",
        p_name: fName.trim() || "Trả nợ",
        p_payer_id: fPayer, p_amount: amount, p_currency: fCurrency,
        p_participant_ids: [fReceiver], p_prepaid: false,
      };
    } else {
      if (!fName.trim() || fParts.length === 0) return;
      payload = {
        p_type: "expense",
        p_name: fName.trim(),
        p_payer_id: fPayer, p_amount: amount, p_currency: fCurrency,
        p_participant_ids: fParts, p_prepaid: fPrepaid,
      };
    }

    setBusy(true);
    // Đang sửa thì gọi update_entry, đang thêm mới thì gọi add_entry
    const { error } = editingId
      ? await supabase.rpc("update_entry", { p_code: code, p_entry_id: editingId, ...payload })
      : await supabase.rpc("add_entry", { p_code: code, ...payload });
    setBusy(false);
    if (error) { failToast("Chưa lưu được khoản này. Thử lại nhé.", error); return; }

    // Báo ngắn gọn đã lưu gì, rồi đóng tấm nhập: dòng mới hiện ngay đầu danh sách
    const label = fType === "transfer" ? `${nameOf(fPayer)} trả nợ ${nameOf(fReceiver)}` : payload.p_name;
    showToast(`${editingId ? "Đã cập nhật" : "Đã thêm"} ${label} · ${fmt(toVND(amount, fCurrency, rates))}`);

    setEditingId(null);
    setFName(""); setFAmount(""); setFPrepaid(false);
    setFParts(members.map((m) => m.id));
    setSheetOpen(false);
    load();
  }

  // Nút "Thêm khoản chi": form trống, người trả = tôi, chia sẵn cho cả nhóm
  function openAdd() {
    setEditingId(null);
    setFType("expense");
    setFName(""); setFAmount(""); setFPrepaid(false);
    setFParts(members.map((m) => m.id));
    if (meId) setFPayer(meId);
    setFormError("");
    setSheetOpen(true);
  }

  // Màn hình chuyển tiền: số tiền to + copy, mã QR + lưu ảnh, rồi "đã chuyển xong" để tự ghi khoản trả nợ
  function openPay(t) {
    setAmtCopied(false);
    setAccCopied(false);
    setShowPayQr(false);
    setPay({ fromId: t.fromId, toId: t.toId, amount: Math.round(t.amount) });
  }
  function copyAmount() {
    if (!pay) return;
    navigator.clipboard.writeText(String(pay.amount)).then(
      () => { setAmtCopied(true); setTimeout(() => setAmtCopied(false), 1800); },
      () => showToast("Máy không cho copy tự động. Hãy nhập số tiền trong app ngân hàng.", "error"),
    );
  }
  // Hoàn tác "đã chuyển": xóa đúng khoản trả nợ vừa ghi
  async function undoPaid(entryId) {
    const { error: delErr } = await supabase.rpc("delete_entry", { p_code: code, p_entry_id: entryId });
    if (delErr) { failToast("Chưa hoàn tác được. Xóa khoản này trong danh sách khoản chi nhé.", delErr); return; }
    setJustPaid(null);
    showToast("Đã hoàn tác");
    load();
    setTimeout(() => document.getElementById("part-title")?.focus({ preventScroll: true }), 120);
  }

  async function confirmPaid() {
    if (!pay || payBusy) return;
    setPayBusy(true);
    const done = pay;
    const before = new Set(entries.map((e) => e.id));
    const { error } = await supabase.rpc("add_entry", {
      p_code: code, p_type: "transfer", p_name: "Trả nợ",
      p_payer_id: done.fromId, p_amount: done.amount, p_currency: "VND",
      p_participant_ids: [done.toId], p_prepaid: false,
    });
    if (error) { setPayBusy(false); failToast("Chưa ghi nhận được. Thử lại nhé.", error); return; }
    // Tìm khoản vừa ghi để "Hoàn tác" xóa đúng khoản đó
    const { data: fresh } = await supabase.rpc("get_trip_data", { p_code: code });
    const created = fresh?.entries?.find((e) => !before.has(e.id) && e.type === "transfer" && e.payer_id === done.fromId && e.participant_ids?.[0] === done.toId);
    setPayBusy(false);
    setPay(null);
    load();
    const self = done.fromId === meId;
    if (self) {
      setJustPaid({ fromId: done.fromId, toId: done.toId, amount: done.amount, entryId: created?.id || null });
      setTab("expenses");
      setTimeout(() => document.getElementById("done-title")?.focus({ preventScroll: true }), 60);
    }
    showToast(self ? `Bạn đã chuyển ${nameOf(done.toId)} · ${fmt(done.amount)}` : `Đã ghi ${nameOf(done.fromId)} chuyển ${nameOf(done.toId)} · ${fmt(done.amount)}`, "ok", "",
      created ? { label: "Hoàn tác", run: () => undoPaid(created.id) } : null);
  }

  // Số tài khoản: mở hộp sửa, lưu (chỉ giữ chữ số), copy
  function openBank(m) {
    const b = banks[m.id];
    setBankDraft({ name: b?.bank_name || "", acc: b?.bank_account || "", holder: b?.bank_holder || "" });
    setBankEdit(m);
  }
  async function saveBank(clear = false) {
    if (!bankEdit || bankBusy) return;
    const acc = clear ? "" : bankDraft.acc.replace(/\D/g, "");
    if (!clear && (acc.length < 6 || acc.length > 20)) { showToast("Số tài khoản cần từ 6 đến 20 chữ số.", "error"); return; }
    if (!clear && !bankDraft.name.trim()) { showToast("Nhập tên ngân hàng, ví dụ Vietcombank.", "error"); return; }
    setBankBusy(true);
    const { error } = await supabase.rpc("set_member_bank", {
      p_code: code, p_member_id: String(bankEdit.id),
      p_bank_name: clear ? "" : bankDraft.name, p_bank_account: acc, p_bank_holder: clear ? "" : bankDraft.holder,
    });
    setBankBusy(false);
    if (error) { failToast("Chưa lưu được số tài khoản. Thử lại nhé.", error); return; }
    showToast(clear ? `Đã xóa số tài khoản của ${bankEdit.name}` : `Đã lưu số tài khoản của ${bankEdit.name}`);
    setBankEdit(null);
    load();
  }
  function copyAccount(acc) {
    navigator.clipboard.writeText(acc).then(
      () => { setAccCopied(true); setTimeout(() => setAccCopied(false), 1800); },
      () => showToast("Máy không cho copy tự động. Hãy gõ số tài khoản trong app ngân hàng.", "error"),
    );
  }
  const maskAcc = (a) => (a && a.length > 6 ? `${a.slice(0, 3)}···${a.slice(-3)}` : a);

  // Menu ···: mở thì đưa focus vào mục đầu, Esc hoặc bấm ra ngoài thì đóng. Esc cũng đóng màn hình chuyển tiền.
  useEffect(() => {
    if (menuOpen) menuFirstRef.current?.focus();
  }, [menuOpen]);
  useEffect(() => {
    if (!menuOpen && !pay && !bankEdit) return;
    function onKey(e) {
      if (e.key !== "Escape") return;
      if (menuOpen) menuBtnRef.current?.focus();
      setMenuOpen(false);
      if (bankEdit) setBankEdit(null); else setPay(null); // hộp số tài khoản nằm trên cùng thì đóng nó trước
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, pay, bankEdit]);

  function closeSheet() {
    setSheetOpen(false);
    cancelEdit();
  }

  // Bấm "Sửa" trên 1 khoản: đổ dữ liệu khoản đó ngược vào form
  function startEdit(e) {
    setEditingId(e.id);
    setFType(e.type);
    setFName(e.type === "transfer" && (e.name === "Chuyển tiền" || e.name === "Trả nợ") ? "" : e.name);
    setFPayer(e.payer_id);
    if (e.type === "transfer") setFReceiver(e.participant_ids[0]);
    else setFParts(e.participant_ids);
    setFCurrency(e.currency);
    setFAmount(formatAmountInput(String(e.amount), "", null, e.currency !== "VND"));
    setFPrepaid(!!e.prepaid);
    setFormError("");
    setSheetOpen(true);
  }

  // Đổi sang VND thì làm tròn số đang nhập, vì VND không có số lẻ
  function changeCurrency(cur) {
    setFCurrency(cur);
    if (cur === "VND" && fAmount) setFAmount(formatAmountInput(String(Math.round(parseAmount(fAmount))), "", null, false));
  }

  function cancelEdit() {
    setEditingId(null);
    setFName(""); setFAmount(""); setFPrepaid(false);
    setFParts(members.map((m) => m.id));
  }

  // Mở modal thêm thành viên mới (vd: có thêm bạn rủ đi sau khi đã tạo chuyến)
  function openAddMember() {
    setMemberNameInput("");
    setMemberModal({ mode: "add" });
  }

  // Mở modal đổi tên thành viên, có sẵn tên cũ trong ô nhập
  function openRenameMember(m) {
    setMemberNameInput(m.name);
    setMemberModal({ mode: "rename", id: m.id, oldName: m.name });
  }

  // Lưu modal thêm/sửa thành viên — dùng chung cho cả 2 việc, chỉ khác hàm RPC gọi
  async function submitMemberModal() {
    const name = memberNameInput.trim();
    if (!name || !memberModal) return;
    if (memberModal.mode === "rename" && name === memberModal.oldName) { setMemberModal(null); return; }

    setMemberBusy(true);
    const { error } = memberModal.mode === "add"
      ? await supabase.rpc("add_member", { p_code: code, p_name: name })
      : await supabase.rpc("rename_member", { p_code: code, p_member_id: memberModal.id, p_name: name });
    setMemberBusy(false);

    if (error) { failToast(memberModal.mode === "add" ? "Chưa thêm được thành viên. Thử lại nhé." : "Chưa đổi được tên. Thử lại nhé.", error); return; }
    setMemberModal(null);
    load();
  }

  // Xóa thật, không khôi phục được, nên có hộp xác nhận nói rõ xóa khoản nào
  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.rpc("delete_entry", { p_code: code, p_entry_id: deleteTarget.id });
    setDeleting(false);
    if (error) { failToast("Chưa xóa được. Thử lại nhé.", error); return; }
    if (deleteTarget.id === editingId) closeSheet(); // khoản đang sửa đã bị xóa thì đóng tấm nhập
    setDeleteTarget(null);
    load();
  }

  // Đổi tên chuyến đi (trong modal Cài đặt)
  async function saveTripName() {
    if (!tripNameInput.trim()) return;
    const { error } = await supabase.rpc("rename_trip", { p_code: code, p_name: tripNameInput.trim() });
    if (error) { failToast("Chưa đổi được tên chuyến. Thử lại nhé.", error); return; }
    setTrip({ ...trip, name: tripNameInput.trim() });
    setTripNameSaved(true);
    setTimeout(() => setTripNameSaved(false), 1500);
  }

  // Tỉ giá chỉ có hiệu lực khi đã lưu: đang gõ dở không làm nhảy số của cả nhóm
  async function saveRates(next) {
    const clean = {};
    for (const [cur, v] of Object.entries(next)) {
      const rate = Number(v);
      if (!(rate > 0)) { setCurError(`Tỉ giá ${cur} phải lớn hơn 0.`); return false; }
      clean[cur] = rate;
    }
    const { error } = await supabase.rpc("update_rates", { p_code: code, p_rates: clean });
    if (error) { failToast("Chưa lưu được tỉ giá. Thử lại nhé.", error); return false; }
    setRates(clean);
    setCurError("");
    return true;
  }

  function addCurrency() {
    const cur = newCur.trim().toUpperCase();
    const rate = parseFloat(newRate);
    if (!/^[A-Z]{3}$/.test(cur)) { setCurError("Mã tiền tệ phải gồm 3 chữ cái (vd: JPY, CAD, KRW)"); return; }
    if (rates[cur]) { setCurError("Tiền tệ " + cur + " đã có rồi"); return; }
    if (!rate || rate <= 0) { setCurError("Nhập tỉ giá hợp lệ (1 " + cur + " = ? đồng)"); return; }
    // tiền tệ mới lưu thẳng lên Supabase luôn
    saveRates({ ...rates, [cur]: rate }).then((ok) => { if (ok) { setNewCur(""); setNewRate(""); } });
  }

  // ---- Upload ảnh QR lên Supabase Storage rồi gắn link vào member ----
  async function uploadQR(member, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { showToast("Chọn một file ảnh, ví dụ ảnh chụp màn hình mã QR.", "error"); return; }
    setQrBusyId(member.id);
    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const path = `${trip.id}/${member.id}-${Date.now()}.${ext}`; // tên file ngẫu nhiên, không ai đoán được

    const { error: upErr } = await supabase.storage.from("qr-codes").upload(path, file);
    if (upErr) { setQrBusyId(null); failToast("Chưa tải được ảnh lên. Thử lại nhé.", upErr); return; }

    const { data: pub } = supabase.storage.from("qr-codes").getPublicUrl(path);
    const { error } = await supabase.rpc("set_member_qr", {
      p_code: code, p_member_id: member.id, p_qr_url: pub.publicUrl,
    });
    setQrBusyId(null);
    if (error) { failToast("Ảnh đã tải lên nhưng chưa gắn được vào mã QR. Thử lại nhé.", error); return; }
    load();
  }

  // Lưu / bỏ lưu chuyến. Chưa đăng nhập mà bấm Lưu -> ghi nhớ ý định
  // vào bộ nhớ trình duyệt rồi đưa đi đăng nhập, quay về sẽ tự lưu nốt.
  async function toggleSave() {
    if (!session) { setLoginPrompt(true); return; } // nói rõ sắp đăng nhập Google rồi mới đưa đi
    const fn = saved ? "unsave_trip" : "save_trip_to_account";
    const { error } = await supabase.rpc(fn, { p_code: code });
    if (error) { failToast("Chưa lưu được chuyến. Thử lại nhé.", error); return; }
    setSaved(!saved);
  }

  function startLogin() {
    localStorage.setItem("tripsplit_pending_save", code);
    supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.href }, // đăng nhập xong quay về ĐÚNG trang chuyến này
    });
  }

  async function saveItinerary() {
    const { error } = await supabase.rpc("set_itinerary", { p_code: code, p_url: itinInput });
    if (error) { failToast("Chưa lưu được link lịch trình. Thử lại nhé.", error); return; }
    setTrip({ ...trip, itinerary_url: itinInput.trim() || null });
    setEditingItin(false);
  }

  function closeSettings() {
    setSettingsOpen(false);
    setRatesDraft(null); setCurError("");
  }

  function openSettings() {
    setTripNameInput(trip.name);
    setSettingsOpen(true);
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 2000); },
      () => showToast("Máy không cho copy tự động. Hãy copy link trên thanh địa chỉ.", "error"),
    );
  }

  // action: { label, run } hiện thành nút trong thông báo (vd "Hoàn tác"), thông báo ở lâu hơn để kịp bấm
  function showToast(text, kind = "ok", detail = "", action = null) {
    setToast({ text, kind, detail, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 10000 : kind === "error" ? 6500 : 2800);
  }

  function toggleDetails() {
    setDetailsOpen((v) => {
      try { localStorage.setItem("tripsplit_details", v ? "0" : "1"); } catch {}
      return !v;
    });
  }

  // Di chuột / focus vào thông báo thì dừng đếm giờ, rời ra thì đếm lại từ đầu (WCAG 2.2.1)
  function holdToast() { clearTimeout(toastTimer.current); }
  function releaseToast() {
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), toast?.action ? 10000 : 2800);
  }

  // Lỗi: một câu tiếng Việt cho người dùng, chi tiết kỹ thuật ở dòng nhỏ cho người quản lý chuyến
  function failToast(text, error) {
    if (error) console.error(error);
    showToast(text, "error", error?.message ? String(error.message).slice(0, 140) : "");
  }

  function chooseMe(id) {
    try { localStorage.setItem(`tripsplit_me_${code}`, id); } catch {}
    setMeId(id);
    if (!editingId) {
      setFPayer(id);
      setFReceiver((members.find((m) => m.id !== id) || members[0]).id);
    }
    setAskWho(false);
  }

  function skipWho() {
    try { localStorage.setItem(`tripsplit_me_${code}`, "skip"); } catch {}
    setAskWho(false);
  }

  function dismissTips() {
    try { localStorage.setItem(`tripsplit_tips_${code}`, "done"); } catch {}
    setShowTips(false);
  }

  // ---- Màn hình chờ / lỗi ----
  if (loading) {
    return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: C.text2, background: C.paper }}>Đang tải chuyến đi...</div>;
  }
  if (notFound) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: C.paper, padding: 20 }}>
        <div style={{ textAlign: "center", maxWidth: 360 }}>
          <div style={{ fontWeight: 800, fontSize: "1.125rem", marginTop: 10 }}>Không tìm thấy chuyến đi</div>
          <div style={{ fontSize: "0.9375rem", color: C.text2, marginTop: 8, lineHeight: 1.6 }}>
            Link có thể bị thiếu ký tự khi copy. Kiểm tra lại link trong group chat, hoặc về trang chủ tạo chuyến mới.
          </div>
          <Link href="/" style={{ display: "inline-block", marginTop: 18, background: C.ink, color: "#fff", borderRadius: 10, padding: "12px 20px", fontWeight: 700, fontSize: "0.9375rem", textDecoration: "none" }}>Về trang chủ</Link>
        </div>
      </div>
    );
  }

  const currencyList = Object.keys(rates);
  const allIds = members.map((m) => m.id);
  const fieldLabel = { display: "block", fontSize: "0.84375rem", fontWeight: 600, color: C.ink, marginBottom: 5 };
  const sectionHead = { fontSize: "1.125rem", fontWeight: 800, color: C.ink, marginTop: 26, marginBottom: 10 }; // tách riêng để ghi đè marginTop không lẫn với shorthand
  const settingsHead = { fontSize: "0.84375rem", fontWeight: 700, color: C.ink, marginBottom: 8 };

  // Header: nút Mời bạn (copy link) và menu ··· cho các việc ít dùng (Cài đặt, Lưu chuyến, Trợ giúp)
  const iconBtn = { height: 40, minWidth: 40, padding: wide ? "0 14px" : 0, borderRadius: 12, border: "none", background: C.fill, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 700, fontSize: "0.84375rem", whiteSpace: "nowrap", flexShrink: 0 };
  const menuItem = { width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 12px", border: "none", background: "none", borderRadius: 10, color: C.ink, fontSize: "0.9375rem", fontWeight: 600, cursor: "pointer", textAlign: "left" };
  const shareBtn = (
    <button type="button" onClick={copyLink} aria-label={wide ? undefined : (copied ? "Đã copy link chuyến đi" : "Mời bạn: copy link chuyến đi")}
      style={{ ...iconBtn, background: copied ? C.selected : C.fill, color: copied ? C.accText : C.ink }}>
      {copied ? <Check size={19} weight="bold" aria-hidden="true" /> : <ShareNetwork size={19} weight="bold" aria-hidden="true" />}
      {wide && (copied ? "Đã copy link" : "Mời bạn")}
    </button>
  );
  const menuItems = [
    { label: "Cài đặt chuyến đi", Icon: GearSix, run: openSettings },
    { label: saved ? "Đã lưu vào tài khoản" : "Lưu chuyến đi", Icon: saved ? CheckCircle : BookmarkSimple, run: toggleSave },
    { label: "Trợ giúp", Icon: Question, run: () => setHelpOpen(true) },
  ];
  const menuBtn = (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <button ref={menuBtnRef} type="button" aria-label="Thêm tùy chọn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)} style={iconBtn}>
        <DotsThree size={22} weight="bold" aria-hidden="true" />
      </button>
      {menuOpen && (
        <>
          <div onClick={() => setMenuOpen(false)} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 30 }} />
          <div role="menu" aria-label="Tùy chọn chuyến đi"
            onKeyDown={(e) => {
              const items = [...e.currentTarget.querySelectorAll('[role="menuitem"]')];
              const at = items.indexOf(document.activeElement);
              const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
              if (go === undefined) return;
              e.preventDefault();
              items[(go + items.length) % items.length]?.focus();
            }}
            style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 31, background: "#fff", borderRadius: 14, padding: 6, minWidth: 230, boxShadow: `0 0 0 1px ${C.line}` }}>
            {menuItems.map(({ label, Icon, run }, idx) => (
              <button key={label} ref={idx === 0 ? menuFirstRef : undefined} type="button" role="menuitem" className="menuitem"
                onClick={() => { setMenuOpen(false); run(); }} style={menuItem}>
                <Icon size={19} weight="bold" color={label.startsWith("Đã lưu") ? C.tealText : C.text2} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );

  // ---- Hóa đơn tất toán: chia phần của bạn và cả nhóm ----
  const rcMineOut = transactions.filter((t) => t.fromId === meId);
  const rcMineIn = transactions.filter((t) => t.toId === meId);
  const rcOthers = transactions.filter((t) => t.fromId !== meId && t.toId !== meId);
  const rcHasMine = rcMineOut.length + rcMineIn.length > 0;
  const receiptLine = (t) => {
    const from = t.fromId === meId ? "Bạn" : t.from;
    const to = t.toId === meId ? "bạn" : t.to;
    const done = paidBetween(t.fromId, t.toId);
    return (
      <li key={t.fromId + t.toId} style={{ padding: "7px 0" }}>
        <div className="rline">
          <span className="rwho">{from} <span aria-hidden="true" style={{ color: C.text2, fontWeight: 400 }}>→</span><span className="sr-only"> chuyển cho </span> {to}</span>
          <span className="rdots" aria-hidden="true" />
          <span className="ramt">{done > 0 ? <span style={{ fontWeight: 600, color: C.text2 }}>còn </span> : null}{fmt(t.amount)}</span>
          {t.fromId === meId && (
            <button type="button" onClick={() => openPay(t)} aria-label={`Trả ${t.to} ${fmt(t.amount)}`}
              style={{ marginLeft: 4, alignSelf: "center", background: C.coral, color: "#fff", border: "none", borderRadius: 8, padding: "6px 11px", fontWeight: 800, fontSize: "0.84375rem", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
              <QrCode size={14} weight="bold" aria-hidden="true" />Trả
            </button>
          )}
        </div>
      </li>
    );
  };
  // Mục "ĐÃ CHUYỂN" cuối hóa đơn: mỗi khoản trả nợ một dòng xám có dấu check. Dòng của mình bấm được để sửa.
  const doneTransfers = entries.filter((e) => e.type === "transfer").reverse();
  const receiptDone = doneTransfers.length === 0 ? null : (
    <section aria-label="Đã chuyển" style={{ marginTop: transactions.length ? 14 : 0 }}>
      <div className="rsect" aria-hidden="true">ĐÃ CHUYỂN</div>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {doneTransfers.map((e) => {
          const mine = e.payer_id === meId;
          const from = mine ? "Bạn" : nameOf(e.payer_id);
          const to = e.participant_ids[0] === meId ? "bạn" : nameOf(e.participant_ids[0]);
          const amt = fmt(toVND(e.amount, e.currency, rates));
          return (
            <li key={e.id} style={{ padding: "5px 0" }}>
              <div className="rline" style={{ color: C.text2 }}>
                <Check size={14} weight="bold" color={C.tealText} aria-hidden="true" style={{ alignSelf: "center", flexShrink: 0 }} />
                <span className="rwho" style={{ fontWeight: 600 }}>{from} <span aria-hidden="true">→</span><span className="sr-only"> đã chuyển cho </span> {to}</span>
                <span className="rdots" aria-hidden="true" />
                <span className="ramt" style={{ fontWeight: 700 }}>{amt}</span>
                {mine && (
                  <button type="button" onClick={() => { setTab("expenses"); startEdit(e); }} aria-label={`Sửa khoản bạn đã chuyển ${nameOf(e.participant_ids[0])} ${amt}`}
                    style={{ alignSelf: "center", border: "none", background: "none", color: C.accText, fontWeight: 700, fontSize: "0.8125rem", textDecoration: "underline", cursor: "pointer", padding: "10px 0 10px 6px", margin: "-10px 0" }}>
                    Sửa
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
  const receiptSection = (label, list) => list.length === 0 ? null : (
    <section aria-label={label}>
      {(rcHasMine || doneTransfers.length > 0) && <div className="rsect" aria-hidden="true">{label.toUpperCase()}</div>}
      <ul style={{ listStyle: "none", padding: 0 }}>{list.map(receiptLine)}</ul>
    </section>
  );

  // Form nhập / sửa khoản dùng chung: trong tấm trượt (điện thoại) hoặc khung bên phải (máy tính)
  const entryForm = (
            <div>
              <div role="tablist" aria-label="Loại khoản" style={{ display: "flex", marginBottom: 14 }}>
                <Tip align="start" style={{ flex: 1 }} text="Một khoản tiền tiêu chung, ví dụ ăn uống, khách sạn, vé. Chọn ai trả và chia cho những ai.">
                <button type="button" role="tab" aria-selected={fType === "expense"} className={`typebtn ${fType === "expense" ? "on" : ""}`} style={{ borderRadius: "10px 0 0 10px" }}
                  onClick={() => setFType("expense")}>Khoản chi</button>
                </Tip>
                <Tip align="end" style={{ flex: 1 }} text="Khi một người chuyển tiền lại cho người khác để trả nợ. Không tính vào chi phí chuyến đi.">
                <button type="button" role="tab" aria-selected={fType === "transfer"} className={`typebtn ${fType === "transfer" ? "on" : ""}`} style={{ borderRadius: "0 10px 10px 0" }}
                  onClick={() => setFType("transfer")}>Trả nợ</button>
                </Tip>
              </div>

              {fType === "expense" ? (
                <>
                  <label htmlFor="f-name" style={fieldLabel}>Tên khoản chi</label>
                  <input id="f-name" ref={sheetNameRef} className="inp" placeholder="vd: Ăn trưa ngày 3" value={fName}
                    onChange={(e) => setFName(e.target.value)} style={{ marginBottom: 12 }} />

                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.3fr) 88px minmax(0,1fr)", gap: 8, marginBottom: 12 }}>
                    <div>
                      <label htmlFor="f-amount" style={fieldLabel}>Số tiền</label>
                      <input id="f-amount" className="inp" type="text" inputMode="decimal" placeholder="0" value={fAmount}
                        onChange={(e) => setFAmount(formatAmountInput(e.target.value, fAmount, e.nativeEvent?.data, fCurrency !== "VND"))} />
                    </div>
                    <div>
                      <label htmlFor="f-currency" style={fieldLabel}>Tiền</label>
                      <select id="f-currency" className="inp" value={fCurrency} onChange={(e) => changeCurrency(e.target.value)}>
                        {currencyList.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="f-payer" style={fieldLabel}>Ai trả</label>
                      <select id="f-payer" className="inp" value={fPayer} onChange={(e) => setFPayer(e.target.value)}>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div id="f-parts-label" style={fieldLabel}>Chia cho ai <span style={{ fontWeight: 400, color: C.text2 }}>· chọn từng người hoặc Cả nhóm</span></div>
                  <div role="group" aria-labelledby="f-parts-label" style={{ display: "flex", gap: "11px 7px", flexWrap: "wrap", marginBottom: 14 }}>
                    {members.map((m) => {
                      const on = fParts.includes(m.id);
                      return (
                        <button type="button" key={m.id} aria-pressed={on} className={`chip ${on ? "on" : ""}`}
                          onClick={() => setFParts((prev) => prev.includes(m.id) ? prev.filter((p) => p !== m.id) : [...prev, m.id])}>
                          {on && <Check size={13} weight="bold" aria-hidden="true" />}{m.name}
                        </button>
                      );
                    })}
                    {(() => {
                      const allOn = allIds.length > 0 && fParts.length === allIds.length;
                      return (
                        <button type="button" aria-pressed={allOn} className={`chip ${allOn ? "on" : ""}`}
                          onClick={() => setFParts(allOn ? [] : allIds)}>
                          {allOn && <Check size={13} weight="bold" aria-hidden="true" />}Cả nhóm
                        </button>
                      );
                    })()}
                  </div>

                  <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: "0.84375rem", marginBottom: 14, cursor: "pointer", lineHeight: 1.45 }}>
                    <input type="checkbox" checked={fPrepaid} onChange={(e) => setFPrepaid(e.target.checked)}
                      style={{ marginTop: 2, width: 18, height: 18, flexShrink: 0, accentColor: C.ink }} />
                    <span>
                      Chi trước chuyến đi (đặt cọc, mua vé trước)
                      <br /><span style={{ fontSize: "0.75rem", color: C.text2 }}>Chỉ để gắn nhãn và gom riêng ở Ai trả ai, không đổi cách chia tiền.</span>
                    </span>
                  </label>
                </>
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", gap: 8, alignItems: "end", marginBottom: 12 }}>
                    <div>
                      <label htmlFor="t-from" style={fieldLabel}>Người trả</label>
                      <select id="t-from" className="inp" value={fPayer} onChange={(e) => setFPayer(e.target.value)}>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                    <ArrowRight size={18} color={C.text2} aria-hidden="true" style={{ marginBottom: 11 }} />
                    <div>
                      <label htmlFor="t-to" style={fieldLabel}>Người nhận</label>
                      <select id="t-to" className="inp" value={fReceiver} onChange={(e) => setFReceiver(e.target.value)}>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 88px", gap: 8, marginBottom: 12 }}>
                    <div>
                      <label htmlFor="t-amount" style={fieldLabel}>Số tiền</label>
                      <input id="t-amount" className="inp" type="text" inputMode="decimal" placeholder="0" value={fAmount}
                        onChange={(e) => setFAmount(formatAmountInput(e.target.value, fAmount, e.nativeEvent?.data, fCurrency !== "VND"))} />
                    </div>
                    <div>
                      <label htmlFor="t-currency" style={fieldLabel}>Tiền</label>
                      <select id="t-currency" className="inp" value={fCurrency} onChange={(e) => changeCurrency(e.target.value)}>
                        {currencyList.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>
                  <label htmlFor="t-note" style={fieldLabel}>Ghi chú <span style={{ fontWeight: 400, color: C.text2 }}>(không bắt buộc)</span></label>
                  <input id="t-note" className="inp" placeholder="vd: Duyên trả lại tiền ăn tối" value={fName}
                    onChange={(e) => setFName(e.target.value)} style={{ marginBottom: 14 }} />
                  <div style={{ fontSize: "0.75rem", color: C.text2, background: CTL, borderRadius: 10, padding: "8px 12px", marginBottom: 14, lineHeight: 1.5 }}>
                    Dùng khi A đưa tiền lại cho B để trả nợ. Khoản này không tính vào chi phí.
                    Nếu A trả hộ một khoản chi cho B (vd tiền homestay), chọn Khoản chi ở trên: A trả, chia cho B.
                  </div>
                </>
              )}

              {formError && (
                <div role="alert" style={{ fontSize: "0.84375rem", color: C.ink, background: C.attention, borderRadius: 10, padding: "9px 12px", marginBottom: 10 }}>{formError}</div>
              )}
              <button type="button" onClick={addEntry} disabled={busy}
                style={{ width: "100%", padding: 12, background: busy ? CTL : (fType === "expense" ? C.coral : C.purple), color: busy ? C.text2 : "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: "0.9375rem", cursor: busy ? "wait" : "pointer" }}>
                {busy ? "Đang lưu..." : editingId ? "Cập nhật khoản này" : (fType === "expense" ? "Lưu khoản chi" : "Ghi nhận trả nợ")}
              </button>
            </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.paper, color: C.ink }}>
      <ModalFocus />
      <style>{`
        .chip { display:inline-flex; align-items:center; gap:5px; padding:8px 14px; border:none; border-radius:999px; white-space:nowrap; background:var(--ctl); color:${C.ink}; cursor:pointer; font:inherit; font-size:0.84375rem; user-select:none; transition: background-color .15s, color .15s; }
        .chip.on { background:${C.ink}; color:#fff; }
        .menuitem:hover { background:${C.fill} !important; }
        .entry { transition: box-shadow .15s, transform .1s; }
        .entry:hover { box-shadow: inset 0 0 0 1px ${C.line} !important; }
        .entry:active { transform: scale(.99); }
        @media (prefers-reduced-motion: reduce) { .chip, .entry { transition: none; } .entry:active { transform: none; } }
        .inp { width:100%; padding:12px 12px; border:none; border-radius:10px; background:var(--ctl); font-size:1rem; outline:none; box-shadow:0 0 0 0 rgba(33,158,188,0); transition: box-shadow .15s; }
        .inp:focus { box-shadow:0 0 0 2px ${C.teal}; }
        .donechk { width:40px; height:40px; border-radius:999px; background:${C.tealText}; display:grid; place-items:center; }
        .donechk path { stroke-dasharray:24; stroke-dashoffset:24; animation: drawchk .32s .08s cubic-bezier(.2,.8,.2,1) forwards; }
        @keyframes drawchk { to { stroke-dashoffset:0; } }
        @media (prefers-reduced-motion: reduce) { .donechk path { animation:none; stroke-dashoffset:0; } }
        .receipt { background:${C.fill}; --ctl:#fff; border-radius:14px; position:relative; }
        .rline { display:flex; align-items:baseline; gap:6px; font-size:0.9375rem; }
        .rwho { font-weight:700; min-width:0; overflow-wrap:anywhere; }
        .rdots { flex:1; min-width:14px; border-bottom:2px dotted ${C.text2}; opacity:.45; transform:translateY(-4px); }
        .ramt { font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; }
        .rsect { font-size:0.6875rem; letter-spacing:1.5px; font-weight:700; color:${C.text2}; margin:2px 0 0; }
        .receipt section + section { margin-top:14px; }
        .receipt:before { content:""; position:absolute; top:-7px; left:0; right:0; height:14px;
          background:radial-gradient(circle at 8px 0px, transparent 7px, ${C.fill} 7.5px); background-size:18px 14px; }
        .tabs-wide .tabbtn { flex:0 0 auto; padding-left:18px; padding-right:18px; }
        .tabbtn { flex:1; padding:11px 0; border:none; background:transparent; font-size:0.9375rem; font-weight:600; cursor:pointer; border-bottom:3px solid transparent; color:${C.text2}; }
        .tabbtn.on { color:${C.tealDark}; border-bottom-color:${C.coral}; }
        .typebtn { flex:1; padding:11px 0; border:none; background:var(--ctl); font-size:0.84375rem; font-weight:600; cursor:pointer; color:${C.text2}; }
        .typebtn.on { background:${C.ink}; color:#fff; }
        .sheet { animation: sheet-up .22s cubic-bezier(.16,1,.3,1); }
        .scrim { animation: scrim-in .2s ease-out; }
        @keyframes sheet-up { from { transform: translateY(24px); opacity: .6; } to { transform: none; opacity: 1; } }
        @keyframes scrim-in { from { opacity: 0; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .sheet, .scrim { animation: none; } }
      `}</style>

      {/* ===== HEADER =====
          Nền sáng, gọn: tên chuyến + "bạn là ai" bên trái, Mời bạn và menu ··· bên phải.
          Câu trả lời "mình nợ bao nhiêu" nằm ngay dưới, ở đầu màn hình Chuyến đi. */}
      <header style={{ background: C.paper, padding: wide ? "14px 16px 10px" : "8px 16px 4px" }}>
        <div style={{ maxWidth: wide ? 1008 : 608, margin: "0 auto" }}>
          <Link href="/" aria-label="Về trang chủ TripSplit" style={{ display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none", color: C.text2, padding: "4px 0" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill={C.sun} style={{ transform: "rotate(45deg)" }} aria-hidden="true">
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
            </svg>
            <span style={{ ...BRAND_TEXT, opacity: 1 }}>TripSplit</span>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 title={trip.name} style={{ fontSize: "1.375rem", fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.2, overflowWrap: "anywhere", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 3, overflow: "hidden" }}>{trip.name}</h1>
              <div style={{ fontSize: "0.84375rem", color: C.text2, marginTop: 2 }}>
                {members.length} người · {me
                  ? <>bạn là <b style={{ color: C.ink }}>{me.name}</b></>
                  : <button type="button" onClick={() => setAskWho(true)} style={{ border: "none", background: "none", color: C.accText, fontWeight: 700, font: "inherit", textDecoration: "underline", cursor: "pointer", padding: 0 }}>chọn bạn là ai</button>}
              </div>
            </div>
            {shareBtn}
            {menuBtn}
          </div>
        </div>
      </header>

      {/* ===== TABS (máy tính) =====
          Điện thoại dùng thanh dưới cùng (Chuyến đi · + · Ai trả ai), máy tính dùng hai tab này. */}
      {wide && (
        <div role="tablist" aria-label="Phần của chuyến đi" className="tabs-wide" style={{ maxWidth: 1040, margin: "0 auto", padding: "0 16px", display: "flex", position: "sticky", top: 0, zIndex: 5,
          background: `linear-gradient(rgba(28,27,25,.1), rgba(28,27,25,.1)) bottom / 100% 1px no-repeat content-box, ${C.paper}` }}>
          <button role="tab" aria-selected={tab === "expenses"} className={`tabbtn ${tab === "expenses" ? "on" : ""}`} onClick={() => setTab("expenses")}>Chuyến đi</button>
          <button role="tab" aria-selected={tab === "summary"} className={`tabbtn ${tab === "summary" ? "on" : ""}`} onClick={() => { setTab("summary"); load(); }}>Ai trả ai</button>
        </div>
      )}

      <main style={{ maxWidth: wide ? 1040 : 640, margin: "0 auto", padding: wide ? "20px 16px 60px" : "18px 16px 110px" }}>

        {/* ============ TAB 1: SỔ CHI TIÊU ============ */}
        {tab === "expenses" && (
          <div style={wide ? { display: "grid", gridTemplateColumns: "minmax(0,1.35fr) minmax(0,1fr)", gap: 24, alignItems: "start" } : undefined}>
          <div>
            {/* Vừa đánh dấu đã chuyển: thẻ xanh "Đã chuyển xong", Hoàn tác ở ngay đây đến khi tải lại trang */}
            {doneShown && (
              <div style={{ background: C.done, borderRadius: 14, padding: 16, display: "grid", gap: 8, marginBottom: 14 }}>
                <div className="donechk" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <h2 id="done-title" tabIndex={-1} style={{ fontWeight: 800, fontSize: "1.0625rem" }}>Đã chuyển xong cho {nameOf(justPaid.toId)}</h2>
                <div style={{ fontSize: "1.5rem", fontWeight: 800, color: C.tealText, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>{fmt(justPaid.amount)}</div>
                <div style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5 }}>
                  {nameOf(justPaid.toId)} sẽ thấy trong Ai trả ai. {stillOwe > 0 ? `Bạn còn ${stillOwe} lần chuyển nữa bên dưới.` : "Bạn đã cân bằng, không cần chuyển thêm."}
                </div>
                {justPaid.entryId && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: "0.84375rem", color: C.text2 }}>
                    <span>Bấm nhầm?</span>
                    <button type="button" onClick={() => undoPaid(justPaid.entryId)} aria-label={`Hoàn tác: bỏ đánh dấu đã chuyển ${nameOf(justPaid.toId)} ${fmt(justPaid.amount)}`}
                      style={{ border: "none", background: "none", color: C.accText, fontWeight: 800, fontSize: "0.84375rem", textDecoration: "underline", cursor: "pointer", minHeight: 44, padding: "0 4px" }}>
                      Hoàn tác
                    </button>
                  </div>
                )}
              </div>
            )}
            {/* "Phần của bạn": câu trả lời quan trọng nhất (chuyển cho ai, bao nhiêu) nằm ngay đầu màn hình */}
            {!(doneShown && stillOwe === 0 && !transactions.some((t) => t.toId === meId)) && (() => {
              const card = { ...CARD_TONAL, borderRadius: 14, padding: 16, display: "grid", gap: 10 };
              const row = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: CTL, borderRadius: 10, padding: "10px 12px" };
              const bigLabel = { fontSize: "0.84375rem", color: C.text2, fontWeight: 400 };
              const bigNum = (color) => ({ fontSize: "2rem", fontWeight: 800, color, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 });
              const payBtn = { background: C.coral, border: "none", color: "#fff", borderRadius: 10, padding: "11px 14px", fontSize: "0.9375rem", fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, flexShrink: 0, maxWidth: "100%" };
              const btnName = { overflow: "hidden", textOverflow: "ellipsis", maxWidth: 150 };

              if (!me) {
                return (
                  <div style={card}>
                    <h2 id="part-title" tabIndex={-1} style={{ fontWeight: 700, fontSize: "0.9375rem" }}>Bạn là ai trong chuyến này?</h2>
                    <div style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5 }}>Chọn tên để xem bạn cần chuyển hay được nhận lại bao nhiêu.</div>
                    <div style={{ display: "flex", gap: "11px 7px", flexWrap: "wrap" }}>
                      {members.map((m) => (
                        <button type="button" key={m.id} className="chip" onClick={() => chooseMe(m.id)}>{m.name}</button>
                      ))}
                    </div>
                  </div>
                );
              }

              const outgoing = transactions.filter((t) => t.fromId === me.id);
              const incoming = transactions.filter((t) => t.toId === me.id);
              const sum = (list) => list.reduce((a, t) => a + t.amount, 0);
              const paidNote = (fromId, toId, verb) => {
                const done = paidBetween(fromId, toId);
                return done > 0 ? <div style={{ fontSize: "0.75rem", color: C.text2, display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}><Check size={12} weight="bold" color={C.tealText} aria-hidden="true" />{verb} {fmt(done)}, đây là phần còn lại</div> : null;
              };

              if (outgoing.length > 0) {
                const single = outgoing.length === 1 ? outgoing[0] : null;
                return (
                  <div style={card}>
                    <div>
                      <h2 id="part-title" tabIndex={-1} style={bigLabel}>{single ? `Bạn cần chuyển cho ${single.to}` : "Bạn cần chuyển tổng cộng"}</h2>
                      <div style={bigNum(C.orangeText)}>{fmt(sum(outgoing))}</div>
                      {single && paidNote(me.id, single.toId, "Đã chuyển")}
                    </div>
                    {single ? (
                      <button type="button" onClick={() => openPay(single)} aria-label={`Trả ${single.to} ${fmt(single.amount)}`} style={{ ...payBtn, width: "100%", padding: 13 }}>
                        <QrCode size={18} weight="bold" aria-hidden="true" /><span style={{ ...btnName, maxWidth: "none" }}>Trả {single.to}</span>
                      </button>
                    ) : outgoing.map((t) => (
                      <div key={t.toId} style={row}>
                        <div style={{ fontSize: "0.84375rem", fontWeight: 600, minWidth: 0 }}>
                          cho {t.to}
                          <div style={{ fontSize: "1.125rem", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{fmt(t.amount)}</div>
                          {paidNote(me.id, t.toId, "Đã chuyển")}
                        </div>
                        <button type="button" onClick={() => openPay(t)} aria-label={`Trả ${t.to} ${fmt(t.amount)}`} style={payBtn}>
                          <QrCode size={17} weight="bold" aria-hidden="true" /><span style={btnName}>Trả {t.to}</span>
                        </button>
                      </div>
                    ))}
                    <div style={{ fontSize: "0.75rem", color: C.text2, lineHeight: 1.5 }}>
                      Bấm Trả để xem số tài khoản hoặc mã QR. Chuyển xong thì đánh dấu đã chuyển.
                    </div>
                  </div>
                );
              }

              if (incoming.length > 0) {
                return (
                  <div style={card}>
                    <div>
                      <h2 id="part-title" tabIndex={-1} style={bigLabel}>Bạn được nhận lại tổng cộng</h2>
                      <div style={bigNum(C.tealText)}>{fmt(sum(incoming))}</div>
                    </div>
                    {incoming.map((t) => (
                      <div key={t.fromId} style={row}>
                        <div style={{ fontSize: "0.84375rem", fontWeight: 600, minWidth: 0 }}>
                          từ {t.from}
                          {paidNote(t.fromId, me.id, "Đã nhận")}
                        </div>
                        <span style={{ fontSize: "0.9375rem", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmt(t.amount)}</span>
                      </div>
                    ))}
                    {me.qr_url ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.84375rem", color: C.text2 }}>
                        <button type="button" onClick={() => setQrView(me.id)} aria-label="Xem mã QR nhận tiền của bạn"
                          style={{ border: "none", padding: 2, margin: -2, background: "none", cursor: "pointer", display: "flex", flexShrink: 0 }}>
                          <img src={me.qr_url} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", border: `1px solid ${C.line}` }} />
                        </button>
                        Mã QR của bạn đã sẵn sàng để mọi người quét.
                      </div>
                    ) : (
                      <>
                        <div style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5 }}>
                          Thêm mã QR ngân hàng để người trả quét là chuyển được. Mở app ngân hàng, vào mã QR nhận tiền, chụp màn hình rồi chọn ảnh đó.
                        </div>
                        <label style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6, background: C.ink, color: "#fff", borderRadius: 10, padding: "11px 16px", fontSize: "0.84375rem", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                          <Plus size={15} weight="bold" aria-hidden="true" />{qrBusyId === me.id ? "Đang tải ảnh..." : "Thêm mã QR"}
                          <input type="file" accept="image/*" className="sr-only"
                            onChange={(ev) => uploadQR(me, ev.target.files[0])} />
                        </label>
                      </>
                    )}
                    <button type="button" onClick={() => openBank(me)}
                      style={{ justifySelf: "start", border: "none", background: "none", padding: "4px 0", cursor: "pointer", fontSize: "0.84375rem", fontWeight: 700, color: C.accText, textAlign: "left" }}>
                      {banks[me.id] ? <>Số tài khoản: {banks[me.id].bank_name} · {maskAcc(banks[me.id].bank_account)} <span style={{ fontWeight: 600, textDecoration: "underline" }}>Sửa</span></> : "+ Thêm số tài khoản (để người trả copy)"}
                    </button>
                  </div>
                );
              }

              if (entries.length === 0) {
                return (
                  <div style={card}>
                    <h2 id="part-title" tabIndex={-1} style={{ fontWeight: 700, fontSize: "0.9375rem" }}>Chưa có khoản chi nào.</h2>
                    <div style={{ fontSize: "0.84375rem", color: C.text2 }}>
                      {wide ? "Nhập khoản đầu tiên ở khung bên phải, phần của bạn sẽ hiện ở đây." : "Bấm nút + ở dưới để nhập khoản đầu tiên, phần của bạn sẽ hiện ở đây."}
                    </div>
                  </div>
                );
              }
              return (
                <div style={{ ...card, background: C.done }}>
                  <h2 id="part-title" tabIndex={-1} style={{ fontWeight: 800, fontSize: "1rem", display: "flex", alignItems: "center", gap: 10 }}>
                    <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 999, background: C.tealText, display: "grid", placeItems: "center", flexShrink: 0 }}>
                      <Check size={16} weight="bold" color="#fff" />
                    </span>
                    Bạn đã cân bằng
                  </h2>
                  <div style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5 }}>
                    {lastMinePaid
                      ? `Đã chuyển ${nameOf(lastMinePaid.participant_ids[0])} ${fmt(toVND(lastMinePaid.amount, lastMinePaid.currency, rates))}. Ghi nhầm thì sửa trong danh sách khoản chi.`
                      : "Bạn không cần chuyển hay nhận thêm gì."}
                  </div>
                </div>
              );
            })()}


            {showTips && !askWho && (
              <div style={{ background: C.fill, borderRadius: 12, padding: "14px 16px", margin: "14px 0" }}>
                <div style={{ fontWeight: 700, fontSize: "0.9375rem", color: C.ink, marginBottom: 8 }}>Cách dùng</div>
                {[
                  wide ? "Bấm Mời bạn ở góc trên để copy link, rồi dán vào group chat." : "Bấm nút chia sẻ ở góc trên để copy link, rồi dán vào group chat.",
                  wide ? "Ai trả tiền gì thì nhập ở khung bên phải. Mỗi người tự nhập khoản mình đã trả." : "Ai trả tiền gì thì bấm nút + ở cuối màn hình. Mỗi người tự nhập khoản mình đã trả.",
                  "Phần của bạn luôn ở đầu trang. Bấm Trả để xem số tài khoản hoặc mã QR, chuyển xong thì bấm Đánh dấu đã chuyển.",
                ].map((t, i) => (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "22px 1fr", fontSize: "0.84375rem", lineHeight: 1.5, color: C.text2, marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, color: C.ink }}>{i + 1}.</span>
                    <span>{t}</span>
                  </div>
                ))}
                <button onClick={dismissTips}
                  style={{ border: "none", background: "none", color: C.ink, fontWeight: 700, fontSize: "0.84375rem", padding: "10px 0 0", cursor: "pointer", textDecoration: "underline" }}>
                  Đã hiểu
                </button>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, margin: "24px 2px 8px" }}>
              <h2 style={{ fontSize: "1.125rem", fontWeight: 800 }}>Khoản chi</h2>
              <span style={{ fontSize: "0.84375rem", color: C.text2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>Tổng {fmt(totalVND)}</span>
            </div>
            {entries.length > 0 && (
              <div style={{ fontSize: "0.75rem", color: C.text2, margin: "0 2px 8px" }}>{wide ? "Bấm vào một khoản để sửa hoặc xóa ở khung bên phải." : "Bấm vào một khoản để sửa hoặc xóa."}</div>
            )}
            {[...entries].reverse().map((e) => {
              const vnd = toVND(e.amount, e.currency, rates);
              const isTransfer = e.type === "transfer";
              const isEditing = e.id === editingId;
              return (
                // Cả hàng là một nút: bấm để đổ khoản này lên form sửa
                <button type="button" key={e.id} className="btn-reset entry" onClick={() => startEdit(e)} aria-current={isEditing || undefined}
                  aria-label={`Sửa ${isTransfer ? `${nameOf(e.payer_id)} trả nợ ${nameOf(e.participant_ids[0])}` : e.name}, ${fmt(vnd)}`}
                  style={{ width: "100%", background: isTransfer ? C.selected : C.fill, boxShadow: isEditing ? `0 0 0 2px ${C.coral}` : "none", borderRadius: 12, padding: "12px 12px 12px 14px", marginBottom: 9, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    {isTransfer ? (
                      <>
                        <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: C.purple, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          {nameOf(e.payer_id)} <ArrowRight size={14} weight="bold" aria-hidden="true" /> {nameOf(e.participant_ids[0])}
                        </div>
                        <div style={{ fontSize: "0.84375rem", color: C.text2, marginTop: 3 }}>{e.name === "Chuyển tiền" ? "Trả nợ" : e.name}</div>
                      </>
                    ) : (
                      <>
                        <div style={{ fontWeight: 600, fontSize: "0.9375rem" }}>
                          {e.name}
                          {e.prepaid && <span style={{ marginLeft: 8, fontSize: "0.6875rem", background: C.sand, color: C.tagText, padding: "2px 8px", borderRadius: 999, fontWeight: 700, whiteSpace: "nowrap" }}>CHI TRƯỚC</span>}
                        </div>
                        <div style={{ fontSize: "0.84375rem", color: C.text2, marginTop: 3 }}>
                          <b style={{ color: C.ink }}>{nameOf(e.payer_id)}</b> trả · chia {e.participant_ids.length === members.length ? "cả nhóm" : e.participant_ids.map(nameOf).join(", ")}
                        </div>
                      </>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", fontVariantNumeric: "tabular-nums" }}>{fmt(vnd)}</div>
                      {e.currency !== "VND" && (
                        <div style={{ fontSize: "0.75rem", color: C.text2 }}>{Number(e.amount).toLocaleString("vi-VN")} {e.currency}</div>
                      )}
                    </div>
                    <CaretRight size={16} color={C.text2} aria-hidden="true" />
                  </div>
                </button>
              );
            })}
            {entries.length === 0 && (
              <div style={{ textAlign: "center", color: C.text2, fontSize: "0.9375rem", padding: "8px 0" }}>
                {wide ? "Chưa có khoản nào. Nhập khoản đầu tiên ở khung bên phải." : "Chưa có khoản nào. Bấm nút + ở dưới để nhập khoản đầu tiên."}
              </div>
            )}

            {/* Link lịch trình: tiện ích phụ, để dưới danh sách cho câu hỏi chính (nợ ai bao nhiêu) nổi lên trên */}
            <div style={{ ...CARD_TONAL, borderRadius: 14, padding: "13px 16px", margin: "18px 0 0", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {!editingItin && trip.itinerary_url && (
                <>
                  <a href={trip.itinerary_url} target="_blank" rel="noopener noreferrer"
                    style={{ flex: 1, minWidth: 120, color: C.accText, fontWeight: 700, fontSize: "0.9375rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    Xem lịch trình chuyến đi <ArrowRight size={16} weight="bold" aria-hidden="true" />
                  </a>
                  <button onClick={() => { setItinInput(trip.itinerary_url); setEditingItin(true); }}
                    style={{ border: "none", background: "none", color: C.text2, fontSize: "0.84375rem", padding: "8px 4px", cursor: "pointer" }}>Sửa link</button>
                </>
              )}
              {!editingItin && !trip.itinerary_url && (
                <button onClick={() => { setItinInput(""); setEditingItin(true); }}
                  style={{ border: "none", background: "none", color: C.text2, fontWeight: 600, fontSize: "0.84375rem", cursor: "pointer", padding: 0, minHeight: 44, margin: "-10px 0" }}>
                  <Plus size={14} weight="bold" aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />Gắn link lịch trình (Google Sheet, Docs...)
                </button>
              )}
              {editingItin && (
                <>
                  <input className="inp" aria-label="Link lịch trình" placeholder="Dán link lịch trình vào đây" value={itinInput}
                    onChange={(e) => setItinInput(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
                  <button onClick={saveItinerary}
                    style={{ background: C.coral, color: "#fff", border: "none", borderRadius: 10, padding: "9px 16px", fontWeight: 700, cursor: "pointer", fontSize: "0.84375rem" }}>Lưu</button>
                  <button onClick={() => setEditingItin(false)}
                    style={{ border: "none", background: "none", color: C.text2, fontSize: "0.84375rem", padding: "8px 4px", cursor: "pointer" }}>Hủy</button>
                </>
              )}
            </div>

          </div>
          {wide && (
            // Máy tính: form luôn mở bên phải, bấm một khoản bên trái để nạp vào đây mà sửa
            <aside aria-labelledby="panel-title"
              style={{ position: "sticky", top: 60, background: editingId ? C.attention : C.fill, "--ctl": "#fff", borderRadius: 14, boxShadow: editingId ? `0 0 0 2px ${C.coral}` : "none", padding: 18, maxHeight: "calc(100vh - 80px)", overflowY: "auto" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
                <h2 id="panel-title" style={{ flex: 1, fontSize: "1.125rem", fontWeight: 800, color: C.ink }}>{editingId ? "Sửa khoản đã nhập" : "Thêm khoản mới"}</h2>
                {editingId && (
                  <>
                    <button type="button" onClick={() => setDeleteTarget(entries.find((x) => x.id === editingId))}
                      style={{ border: "none", background: "none", color: C.orangeText, cursor: "pointer", fontSize: "0.84375rem", fontWeight: 700, padding: "8px 6px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Trash size={15} weight="bold" aria-hidden="true" />Xóa
                    </button>
                    <button type="button" onClick={cancelEdit}
                      style={{ border: "none", background: "none", color: C.ink, cursor: "pointer", fontSize: "0.84375rem", padding: "8px 6px", textDecoration: "underline" }}>Hủy</button>
                  </>
                )}
              </div>
              {entryForm}
            </aside>
          )}
          </div>
        )}

        {/* ============ TAB 2: TỔNG KẾT ============ */}
        {tab === "summary" && (
          <>
          <div style={wide ? { display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 28, alignItems: "start" } : undefined}>
          <div>
            <h2 id="receipt-title" tabIndex={-1} style={{ ...sectionHead, marginTop: 0 }}>Hóa đơn tất toán</h2>
            {/* Hóa đơn: mỗi lần chuyển một dòng "A → B ····· số tiền". Phần của bạn lên đầu, cả nhóm bên dưới.
                Chỉ dòng bạn phải trả mới có nút: hóa đơn để đọc, không để bấm hộ người khác. */}
            <div className="receipt" style={{ padding: "20px 16px 14px" }}>
              {transactions.length === 0 ? (
                <>
                  <div style={{ textAlign: "center", color: C.text2, fontSize: "0.9375rem", marginBottom: doneTransfers.length ? 14 : 0 }}>{entries.length === 0 ? "Chưa có khoản chi nào để tất toán." : "Cả nhóm đã cân bằng, không ai nợ ai."}</div>
                  {receiptDone}
                </>
              ) : (
                <>
                  {receiptSection("Bạn chuyển", rcMineOut)}
                  {receiptSection("Bạn nhận", rcMineIn)}
                  {receiptSection("Cả nhóm", rcOthers)}
                  {receiptDone}
                  <div style={{ textAlign: "center", fontSize: "0.75rem", color: C.text2, marginTop: 10 }}>
                    Chỉ cần {transactions.length} lần chuyển khoản
                  </div>
                </>
              )}
            </div>

            {/* Mã QR nhận tiền: chỉ người được nhận lại tiền mới cần. Hành động nên nằm ở cột chính. */}
            {(() => {
              const receivers = orderedMembers.filter((m) => balances[m.id].net > 1);
              if (receivers.length === 0) return null;
              return (
                <>
                  <h2 style={sectionHead}>Nhận tiền: mã QR, số tài khoản</h2>
                  <div style={{ ...CARD_TONAL, borderRadius: 14, padding: "6px 16px 12px" }}>
                    {receivers.map((m, idx) => {
                      const from = transactions.filter((t) => t.toId === m.id).length;
                      const label = m.id === meId ? "bạn" : m.name;
                      return (
                        <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", borderTop: idx === 0 ? "none" : `1px solid ${C.line}` }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: "0.9375rem" }}>{m.name}{m.id === meId && <span style={{ fontWeight: 400, color: C.text2 }}> (bạn)</span>}</div>
                            <div style={{ fontSize: "0.84375rem", color: C.text2 }}>nhận {fmt(balances[m.id].net)}{from > 0 ? ` từ ${from} người` : ""}</div>
                            {banks[m.id] && m.id !== meId ? (
                              <div style={{ fontSize: "0.84375rem", color: C.ink, fontWeight: 600, paddingTop: 6 }}>{banks[m.id].bank_name} · {maskAcc(banks[m.id].bank_account)}</div>
                            ) : (
                              <button type="button" onClick={() => openBank(m)}
                                style={{ border: "none", background: "none", padding: "6px 0 0", cursor: "pointer", fontSize: "0.84375rem", fontWeight: 700, color: m.id === meId ? C.accText : C.text2, textAlign: "left" }}>
                                {banks[m.id] ? <>{banks[m.id].bank_name} · {maskAcc(banks[m.id].bank_account)} <span style={{ fontWeight: 600, textDecoration: "underline" }}>Sửa</span></> : m.id === meId ? "+ Thêm số tài khoản" : `+ Thêm hộ số tài khoản của ${m.name}`}
                              </button>
                            )}
                          </div>
                          {m.qr_url ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                              <button type="button" onClick={() => setQrView(m.id)} aria-label={`Xem mã QR của ${label}`}
                                style={{ border: "none", padding: 0, background: "none", cursor: "pointer", display: "flex" }}>
                                <img src={m.qr_url} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", border: `1px solid ${C.line}` }} />
                              </button>
                              {m.id === meId && (
                                <label style={{ fontSize: "0.84375rem", color: C.ink, fontWeight: 600, cursor: "pointer", padding: "8px 0", whiteSpace: "nowrap" }}>
                                  {qrBusyId === m.id ? "Đang tải ảnh..." : "Đổi ảnh"}
                                  <input type="file" accept="image/*" className="sr-only" onChange={(ev) => uploadQR(m, ev.target.files[0])} />
                                </label>
                              )}
                            </div>
                          ) : (
                            <label style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.84375rem", color: C.ink, fontWeight: 700, background: CTL, borderRadius: 9, padding: "9px 12px", cursor: "pointer", whiteSpace: "nowrap" }}>
                              <Plus size={14} weight="bold" aria-hidden="true" />{qrBusyId === m.id ? "Đang tải ảnh..." : m.id === meId ? "Thêm mã QR" : `Thêm QR hộ ${m.name}`}
                              <input type="file" accept="image/*" className="sr-only" onChange={(ev) => uploadQR(m, ev.target.files[0])} />
                            </label>
                          )}
                        </div>
                      );
                    })}
                    <div style={{ fontSize: "0.75rem", color: C.text2, paddingTop: 4 }}>Chỉ người được nhận lại tiền mới cần. Có mã QR hoặc số tài khoản là người trả chuyển được. Sửa thông tin của mình ở đây; thấy sai ở người khác thì nhắn họ kiểm tra.</div>
                  </div>
                </>
              );
            })()}
          </div>
          {!wide && (
            <button type="button" aria-expanded={detailsOpen} aria-controls="details-panel" onClick={toggleDetails}
              style={{ marginTop: 22, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: "#fff", border: "none", boxShadow: `inset 0 0 0 1.5px ${C.line}`, borderRadius: 14, padding: "14px 16px", cursor: "pointer", color: C.ink, textAlign: "left" }}>
              <span>
                <span style={{ display: "block", fontWeight: 800, fontSize: "0.9375rem" }}>Xem chi tiết</span>
                <span style={{ display: "block", fontSize: "0.78125rem", color: C.text2 }}>Tổng quan · từng người · bảng chia · chuyện bên lề</span>
              </span>
              <CaretDown size={18} weight="bold" aria-hidden="true" style={{ flexShrink: 0, transform: detailsOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
            </button>
          )}
          {(wide || detailsOpen) && (
          <div id="details-panel">
            {/* ---- Cột phụ: số liệu để hiểu vì sao ra các con số bên trái ---- */}
            <h2 style={wide ? { ...sectionHead, marginTop: 0 } : sectionHead}>Tổng quan</h2>
            {/* Điện thoại: "Tổng chi" chiếm cả hàng, hai ô còn lại chung một hàng, để số tiền không bị ngắt dòng */}
            <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: 9 }}>
              {[
                ["Tổng chi", fmt(totalVND)],
                ["Trung bình mỗi người", members.length > 0 ? fmt(totalVND / members.length) : "—"],
                prepaidList.length > 0
                  ? ["Chi trước chuyến đi", `${Math.round((prepaidTotal / Math.max(totalVND, 1)) * 100)}%`]
                  : ["Số khoản chi", String(realExpenses.length)],
              ].map(([k, v], idx) => (
                <div key={k} style={{ ...CARD_TONAL, borderRadius: 12, padding: "11px 12px", minWidth: 0, gridColumn: !wide && idx === 0 ? "1 / -1" : undefined }}>
                  <div style={{ fontSize: "0.75rem", color: C.text2 }}>{k}</div>
                  <div style={{ fontSize: wide ? "1.125rem" : "1rem", fontWeight: 800, marginTop: 2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{v}</div>
                </div>
              ))}
            </div>

            {/* Gộp "chi phí mỗi người" và "số dư từng người" thành một bảng: mỗi người một dòng */}
            <h2 style={sectionHead}>Chi tiết từng người</h2>
            <div style={{ ...CARD_TONAL, borderRadius: 14, padding: "14px 16px" }}>
              {(() => {
                // Điện thoại: rút gọn số (2.818k) để 4 cột vừa màn hình; máy tính: số đầy đủ
                const num = (n) => (wide ? Math.round(n).toLocaleString("vi-VN") : fmtK(n));
                const signed = (n) => (Math.abs(n) < 1 ? "0" : (n > 0 ? "+" : "−") + num(Math.abs(n)));
                const th = { fontSize: "0.75rem", fontWeight: 600, color: C.text2, textAlign: "right", padding: "0 0 8px 8px", whiteSpace: "nowrap" };
                const td = { textAlign: "right", padding: "9px 0 9px 8px", borderTop: `1px solid ${C.line}`, whiteSpace: "nowrap" };
                return (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84375rem", fontVariantNumeric: "tabular-nums", tableLayout: "auto" }}>
                    <thead>
                      <tr>
                        <th scope="col" style={{ ...th, textAlign: "left", paddingLeft: 0 }}>Người</th>
                        <th scope="col" style={th}>Đã ứng</th>
                        <th scope="col" style={th}>Phần chi phí</th>
                        <th scope="col" style={th}>Số dư</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderedMembers.map((m) => {
                        const net = balances[m.id].net;
                        const mine = m.id === meId;
                        // Các khoản trả nợ của người này, gộp theo người kia: "đã trả An 1.065k", "đã nhận từ Chi 300k"
                        const flows = {};
                        entries.forEach((e) => {
                          if (e.type !== "transfer") return;
                          const vnd = toVND(e.amount, e.currency, rates);
                          const to = e.participant_ids[0];
                          if (e.payer_id === m.id) flows[`s${to}`] = { kind: "sent", who: to, amt: (flows[`s${to}`]?.amt || 0) + vnd };
                          if (to === m.id) flows[`g${e.payer_id}`] = { kind: "got", who: e.payer_id, amt: (flows[`g${e.payer_id}`]?.amt || 0) + vnd };
                        });
                        const flowList = Object.values(flows);
                        return (
                          <tr key={m.id} style={{ fontWeight: mine ? 700 : 400 }}>
                            <th scope="row" style={{ ...td, textAlign: "left", paddingLeft: 0, fontWeight: mine ? 700 : 600, whiteSpace: "normal" }}>
                              {m.name}{mine && <span style={{ fontWeight: 400, color: C.text2 }}> (bạn)</span>}
                              {flowList.map((f) => (
                                <div key={f.kind + f.who} style={{ fontSize: "0.75rem", fontWeight: 400, color: C.text2, display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                                  <Check size={12} weight="bold" color={C.tealText} aria-hidden="true" style={{ flexShrink: 0 }} />
                                  {f.kind === "sent" ? `đã trả ${nameOf(f.who)}` : `đã nhận từ ${nameOf(f.who)}`} {num(f.amt)}
                                </div>
                              ))}
                            </th>
                            <td style={td}>{num(detail[m.id].paidExp)}</td>
                            <td style={td}>{num(detail[m.id].shareExp)}</td>
                            <td style={{ ...td, fontWeight: 800, color: Math.abs(net) < 1 ? C.text2 : net > 0 ? C.tealText : C.orangeText }}>{signed(net)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })()}
              <div style={{ fontSize: "0.75rem", color: C.text2, marginTop: 8, lineHeight: 1.5 }}>
                Đã ứng = tiền đã trả cho các khoản chi của nhóm. Số dư = đã ứng trừ phần chi phí, đã tính các khoản trả nợ ghi dưới tên: dương là còn được nhận lại, âm là còn phải trả.{wide ? " Đơn vị: đồng." : " Số làm tròn đến nghìn đồng."}
              </div>
            </div>

            <h2 style={sectionHead}>Chuyện bên lề</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
              <div style={{ background: C.selected, color: C.ink, borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: "0.75rem", opacity: 0.75 }}>Đại gia của chuyến đi 👑</div>
                <div style={{ fontWeight: 800, fontSize: "1.125rem", marginTop: 3 }}>{hasTopSpender ? topSpender.name : "—"}</div>
                <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>{hasTopSpender ? "ứng trước " + fmt(paidReal[topSpender.id]) : ""}</div>
              </div>
              <div style={{ background: C.fill, color: C.ink, borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: "0.75rem", opacity: 0.85 }}>Khoản chi khủng nhất 💸</div>
                <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginTop: 3, color: C.ink }}>{biggestExpense?.name || "—"}</div>
                <div style={{ fontSize: "0.75rem" }}>{biggestExpense ? fmt(toVND(biggestExpense.amount, biggestExpense.currency, rates)) : ""}</div>
              </div>
            </div>
          </div>
          )}
          </div>
          {/* Bảng chia từng khoản: để cả nhóm soát lại, mở khi cần */}
          {(wide || detailsOpen) && <button type="button" aria-expanded={showMatrix} onClick={() => setShowMatrix((v) => !v)}
            style={{ marginTop: 26, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: C.fill, border: "none", borderRadius: 14, padding: "14px 16px", cursor: "pointer", color: C.ink, textAlign: "left" }}>
            <span>
              <span style={{ display: "block", fontWeight: 800, fontSize: "0.9375rem" }}>Bảng chia từng khoản</span>
              <span style={{ display: "block", fontSize: "0.84375rem", color: C.text2 }}>Mỗi khoản chia cho ai bao nhiêu, để soát lại trước khi chuyển</span>
            </span>
            <CaretDown size={18} weight="bold" aria-hidden="true" style={{ flexShrink: 0, transform: showMatrix ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
          </button>}
          </>
        )}

        {/* ============ BẢNG CHIA — cả nhóm xem lại lần cuối trước khi chuyển tiền ============ */}
        {tab === "summary" && showMatrix && (wide || detailsOpen) && (() => {
          const scrollMode = members.length > 4; // nhiều người thì cuộn ngang, cột tên khoản đứng yên
          const newestFirst = [...entries].reverse(); // giống danh sách khoản chi: mới nhất ở trên
          const expRows = newestFirst.filter((e) => e.type === "expense");
          const trfRows = newestFirst.filter((e) => e.type === "transfer");

          // Xanh lá = đã trả / được nhận lại, đỏ = phải trả (cùng nghĩa với số dư ở trên)
          const T = {
            pos: "rgba(19,122,82,.16)", neg: "rgba(180,35,24,.13)",
            pos2: "rgba(19,122,82,.08)", neg2: "rgba(180,35,24,.07)",
            posStrong: "rgba(19,122,82,.26)", negStrong: "rgba(180,35,24,.22)",
          };

          // Số ròng của 1 người ở 1 dòng = đã trả - phải chịu
          const netOf = (e, m) => {
            const vnd = toVND(e.amount, e.currency, rates);
            const share = e.participant_ids.includes(m.id) ? vnd / e.participant_ids.length : 0;
            const paid = e.payer_id === m.id ? vnd : 0;
            return { net: paid - share, involved: paid > 0 || share > 0 };
          };
          const signedK = (net) => {
            const k = Math.round(net / 1000);
            return k === 0 ? "0" : (k > 0 ? "+" : "−") + Math.abs(k).toLocaleString("vi-VN") + "k";
          };
          const bgFor = (net, level) => {
            const k = Math.round(net / 1000);
            if (k === 0) return C.fill;
            const set = level === "soft" ? [T.pos2, T.neg2] : level === "strong" ? [T.posStrong, T.negStrong] : [T.pos, T.neg];
            return k > 0 ? set[0] : set[1];
          };

          const stickyLeft = scrollMode ? { position: "sticky", left: 0, zIndex: 1 } : {};
          const itemCell = { padding: "7px 8px", borderRadius: 6, textAlign: "left", fontSize: "0.75rem", lineHeight: 1.35, ...stickyLeft };
          const numCell = { padding: "10px 2px", borderRadius: 6, textAlign: "center", fontSize: "0.75rem", whiteSpace: "nowrap" };
          const subStyle = { fontSize: "0.75rem", color: C.text2, fontWeight: 400 };
          const thStyle = {
            padding: "10px 0 6px", fontSize: "0.75rem", fontWeight: 700, color: C.ink, background: C.paper,
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            ...(scrollMode ? {} : { position: "sticky", top: wide ? 44 : 0, zIndex: 4 }),
          };
          const nameHeader = (
            <tr>
              <th style={{ ...thStyle, ...stickyLeft, zIndex: 2 }}></th>
              {orderedMembers.map((m) => <th key={m.id} scope="col" style={{ ...thStyle, ...(m.id === meId ? { background: C.fill, borderRadius: 6 } : {}) }}>{m.name}</th>)}
            </tr>
          );
          const itemColW = wide ? 220 : 104; // cột tên khoản: máy tính đủ chỗ để tên nằm trên một dòng
          const tableStyle = { width: "100%", minWidth: itemColW + members.length * 56, tableLayout: "fixed", borderCollapse: "separate", borderSpacing: 3 };
          const cols = (
            <colgroup>
              <col style={{ width: itemColW }} />
              {orderedMembers.map((m) => <col key={m.id} />)}
            </colgroup>
          );

          const sectionRow = (label) => (
            <tr key={label}>
              <td colSpan={members.length + 1}
                style={{ background: "transparent", padding: "12px 4px 2px", textAlign: "left", fontSize: "0.6875rem", letterSpacing: 1.5, fontWeight: 700, color: C.text2 }}>
                {/* Nhãn nhóm dính bên trái để không bị cắt khi cuộn ngang */}
                <span style={{ position: "sticky", left: 4, display: "inline-block", maxWidth: "calc(100vw - 48px)" }}>{label}</span>
              </td>
            </tr>
          );

          // Bấm vào tên khoản để sửa nếu phát hiện sai
          const renderRow = (e) => {
            const vnd = toVND(e.amount, e.currency, rates);
            const isT = e.type === "transfer";
            const defaultNote = e.name === "Chuyển tiền" || e.name === "Trả nợ";
            return (
              <tr key={e.id}>
                <td style={{ ...itemCell, background: isT ? C.selected : C.fill, padding: 0 }}>
                  <button type="button" className="btn-reset" onClick={() => { setTab("expenses"); startEdit(e); }}
                    aria-label={`Sửa ${isT ? "khoản trả nợ" : e.name}`}
                    style={{ display: "block", width: "100%", padding: itemCell.padding, borderRadius: 6 }}>
                  <div style={{ fontWeight: 700, color: C.ink }}>{isT ? "Trả nợ" : e.name}</div>
                  <div style={subStyle}>
                    {isT ? `${nameOf(e.payer_id)} → ${nameOf(e.participant_ids[0])}` : `${nameOf(e.payer_id)} trả`} · {fmtK(vnd)}
                  </div>
                  {isT && !defaultNote && <div style={subStyle}>{e.name}</div>}
                  {e.currency !== "VND" && (
                    <div style={{ ...subStyle, color: C.text2 }}>{Number(e.amount).toLocaleString("vi-VN")} {e.currency}</div>
                  )}
                  </button>
                </td>
                {orderedMembers.map((m) => {
                  const { net, involved } = netOf(e, m);
                  const zero = Math.round(net / 1000) === 0;
                  return (
                    <td key={m.id}
                      style={{ ...numCell, background: involved ? bgFor(net, isT ? "soft" : "normal") : C.fill, color: !involved || zero ? C.text2 : C.ink, fontWeight: involved && !zero ? 700 : 400 }}>
                      {involved ? signedK(net) : "—"}
                    </td>
                  );
                })}
              </tr>
            );
          };

          if (entries.length === 0) {
            return (
              <div style={{ ...CARD_TONAL, borderRadius: 12, padding: 20, marginTop: 12, textAlign: "center", color: C.text2, fontSize: "0.9375rem" }}>
                Chưa có khoản nào để tổng hợp.
              </div>
            );
          }

          return (
            <>
              <div style={{ fontSize: "0.75rem", color: C.text2, background: C.fill, borderRadius: 10, padding: "10px 12px", margin: "12px 0", lineHeight: 1.5 }}>
                Xem lại trước khi chuyển tiền: có khoản nào thừa hoặc thiếu không, mỗi khoản chia đúng người và đúng số tiền chưa.
                Thấy sai thì bấm tên khoản để sửa.
              </div>

              {/* Nhiều người thì bảng cuộn ngang, mà khung cuộn ngang làm hàng tên hết dính được.
                  Nên vẽ riêng một hàng tên dính dưới thanh tab, cuộn ngang đồng bộ với bảng:
                  cuộn tới đâu vẫn biết cột nào của ai. */}
              {scrollMode && (
                <div ref={matrixHeadRef} aria-hidden="true"
                  style={{ position: "sticky", top: wide ? 44 : 0, zIndex: 4, overflow: "hidden", background: C.paper, boxShadow: `0 1px 0 ${C.line}` }}>
                  <table style={tableStyle}>{cols}<thead>{nameHeader}</thead></table>
                </div>
              )}
              <div style={scrollMode ? { overflowX: "auto" } : undefined}
                onScroll={scrollMode ? (ev) => { if (matrixHeadRef.current) matrixHeadRef.current.scrollLeft = ev.currentTarget.scrollLeft; } : undefined}>
                <table style={tableStyle}>
                  {cols}
                  {/* Ở chế độ cuộn, hàng tên thật vẫn nằm đây cho trình đọc màn hình, chỉ ẩn khỏi mắt */}
                  <thead style={scrollMode ? { visibility: "collapse" } : undefined}>{nameHeader}</thead>
                  <tbody>
                    {expRows.length > 0 && sectionRow("KHOẢN CHI")}
                    {expRows.map(renderRow)}
                    {trfRows.length > 0 && sectionRow("TRẢ NỢ GIỮA CÁC THÀNH VIÊN (KHÔNG TÍNH VÀO CHI PHÍ)")}
                    {trfRows.map(renderRow)}
                    <tr><td colSpan={members.length + 1} style={{ height: 8, padding: 0, background: "transparent" }}></td></tr>
                    <tr>
                      <td style={{ ...itemCell, background: C.fill }}>
                        <div style={{ fontWeight: 700, color: C.ink }}>Chi phí</div>
                        <div style={subStyle}>phần phải chịu</div>
                      </td>
                      {orderedMembers.map((m) => (
                        <td key={m.id} style={{ ...numCell, background: C.fill, color: C.ink, fontWeight: 700 }}>{fmtK(detail[m.id].shareExp)}</td>
                      ))}
                    </tr>
                    <tr>
                      <td style={{ ...itemCell, background: C.fill }}>
                        <div style={{ fontWeight: 700, color: C.ink }}>Số dư</div>
                        <div style={subStyle}>nhận lại / trả thêm</div>
                      </td>
                      {orderedMembers.map((m) => {
                        const net = balances[m.id].net;
                        return (
                          <td key={m.id} style={{ ...numCell, background: bgFor(net, "strong"), color: Math.round(net / 1000) === 0 ? C.text2 : C.ink, fontWeight: 700 }}>
                            {signedK(net)}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: "0.75rem", color: C.text2, marginTop: 12 }}>
                <span><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, marginRight: 6, background: "rgba(19,122,82,.55)" }}></i>Đã trả, được nhận lại</span>
                <span><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, marginRight: 6, background: "rgba(180,35,24,.5)" }}></i>Phải trả</span>
                <span>— Không liên quan</span>
                {me && <span>Cột tô nền là của bạn</span>}
              </div>
              <div style={{ fontSize: "0.75rem", color: C.text2, marginTop: 6 }}>
                Số làm tròn đến nghìn đồng. Số chính xác xem ở Hóa đơn tất toán phía trên.
              </div>
            </>
          );
        })()}
      </main>

      {/* Thanh dưới cùng (điện thoại): Chuyến đi · + · Ai trả ai, như app ngân hàng. Mọi thao tác chính trong tầm ngón cái. */}
      {!wide && !sheetOpen && !pay && (
        <nav aria-label="Điều hướng chuyến đi"
          style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 20, background: "#fff", borderTop: `1px solid ${C.line}`, padding: "6px 16px calc(8px + env(safe-area-inset-bottom, 0px))" }}>
          <div style={{ maxWidth: 608, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center" }}>
            {[["expenses", "Chuyến đi", House], ["summary", "Ai trả ai", HandCoins]].map(([key, label, Icon], idx) => {
              const on = tab === key;
              const item = (
                <button key={key} type="button" aria-current={on ? "page" : undefined}
                  onClick={() => { setTab(key); window.scrollTo(0, 0); if (key === "summary") load(); setTimeout(() => (document.getElementById(key === "summary" ? "receipt-title" : "part-title") || document.getElementById("done-title"))?.focus({ preventScroll: true }), 0); }}
                  style={{ border: "none", background: "none", display: "grid", justifyItems: "center", gap: 2, padding: "6px 0", cursor: "pointer", fontSize: "0.75rem", fontWeight: 700, color: on ? C.accText : C.text2 }}>
                  <Icon size={24} weight={on ? "fill" : "bold"} aria-hidden="true" />{label}
                </button>
              );
              return idx === 0 ? item : [
                <button key="add" type="button" onClick={openAdd} aria-label="Thêm khoản chi"
                  style={{ width: 58, height: 58, borderRadius: 18, background: C.coral, color: "#fff", border: "none", display: "grid", placeItems: "center", margin: "0 24px", cursor: "pointer" }}>
                  <Plus size={26} weight="bold" aria-hidden="true" />
                </button>,
                item,
              ];
            })}
          </div>
        </nav>
      )}

      {/* Màn hình chuyển tiền: số tiền to + copy, mã QR + lưu ảnh, nhắc kiểm tra tên, rồi "đã chuyển xong".
          Điện thoại: tấm trượt từ dưới lên. Máy tính: hộp ở giữa. */}
      {pay && (() => {
        const to = memberOf(pay.toId);
        const self = pay.fromId === meId;
        const toName = to?.name || "";
        const bank = banks[pay.toId];
        const qrOpen = to?.qr_url && (!bank || showPayQr);
        return (
          <div className="scrim" onClick={() => setPay(null)}
            style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.45)", zIndex: 60, display: "flex", alignItems: wide ? "center" : "flex-end", justifyContent: "center", padding: wide ? 16 : 0 }}>
            {/* Nội dung cuộn ở giữa, thanh dưới (nhắc kiểm tra tên + nút đánh dấu) luôn dính đáy: không phải cuộn mới thấy */}
            <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="pay-title" onClick={(e) => e.stopPropagation()}
              style={{ background: "#fff", width: "100%", maxWidth: wide ? 420 : 640, maxHeight: wide ? "calc(100dvh - 32px)" : "94dvh", borderRadius: wide ? 18 : "18px 18px 0 0", display: "flex", flexDirection: "column", overflow: "hidden" }}>
              {/* Đầu tấm dính trên: tên người nhận + nút đóng luôn thấy, kể cả khi cuộn xem mã QR */}
              <div style={{ padding: wide ? "20px 22px 10px" : "8px 18px 10px", display: "grid", gap: 8 }}>
                {!wide && <div style={{ width: 38, height: 4, borderRadius: 4, background: C.line, margin: "0 auto" }} aria-hidden="true" />}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <h2 id="pay-title" style={{ flex: 1, fontSize: "1.125rem", fontWeight: 800 }}>{self ? `Chuyển cho ${toName}` : `${nameOf(pay.fromId)} chuyển cho ${toName}`}</h2>
                  <button type="button" onClick={() => setPay(null)} aria-label="Đóng"
                    style={{ border: "none", background: C.fill, color: C.ink, cursor: "pointer", borderRadius: 999, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <X size={16} weight="bold" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div style={{ overflowY: "auto", padding: wide ? "2px 22px 12px" : "2px 18px 12px", display: "grid", gap: 12 }}>
                <div style={{ ...CARD_TONAL, borderRadius: 14, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ fontSize: "2rem", fontWeight: 800, fontVariantNumeric: "tabular-nums", lineHeight: 1.15, whiteSpace: "nowrap" }}>{fmt(pay.amount)}</div>
                  <button type="button" onClick={copyAmount}
                    style={{ border: "none", background: amtCopied ? C.selected : CTL, color: amtCopied ? C.accText : C.ink, borderRadius: 10, padding: "9px 12px", fontWeight: 700, fontSize: "0.84375rem", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                    {amtCopied ? <Check size={16} weight="bold" aria-hidden="true" /> : <Copy size={16} weight="bold" aria-hidden="true" />}{amtCopied ? "Đã copy" : "Copy số tiền"}
                  </button>
                </div>
                {self && <div style={{ fontSize: "0.8125rem", color: C.text2, lineHeight: 1.5, marginTop: -4 }}>App không chuyển tiền. Chuyển trong app ngân hàng, xong quay lại bấm Đánh dấu đã chuyển.</div>}
                {bank && (
                  <div style={{ ...CARD_TONAL, borderRadius: 14, padding: "12px 14px", display: "grid", gap: 4 }}>
                    <div style={{ fontSize: "0.84375rem", color: C.text2 }}>{bank.bank_name}</div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <div style={{ fontSize: "1.125rem", fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: 0.5, overflowWrap: "anywhere" }}>{bank.bank_account}</div>
                      <button type="button" onClick={() => copyAccount(bank.bank_account)}
                        style={{ border: "none", background: accCopied ? C.selected : CTL, color: accCopied ? C.accText : C.ink, borderRadius: 10, padding: "9px 12px", fontWeight: 700, fontSize: "0.84375rem", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                        {accCopied ? <Check size={16} weight="bold" aria-hidden="true" /> : <Copy size={16} weight="bold" aria-hidden="true" />}{accCopied ? "Đã copy" : "Copy số tài khoản"}
                      </button>
                    </div>
                    {bank.bank_holder && <div style={{ fontSize: "0.84375rem" }}>Chủ tài khoản: <b>{bank.bank_holder}</b></div>}
                  </div>
                )}
                {to?.qr_url && bank && (
                  <button type="button" aria-expanded={showPayQr} onClick={() => setShowPayQr((v) => !v)}
                    style={{ justifySelf: "start", border: "none", background: "none", padding: "0 4px 0 0", minHeight: 44, margin: "-8px 0", cursor: "pointer", color: C.accText, fontWeight: 700, fontSize: "0.84375rem", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <QrCode size={16} weight="bold" aria-hidden="true" />{showPayQr ? "Ẩn mã QR" : "Hoặc quét mã QR"}
                  </button>
                )}
                {qrOpen && (
                  // Mã QR bên trái, nút lưu ảnh + hướng dẫn bên phải: không bị đẩy xuống dưới thanh đáy
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 190px) minmax(0, 1fr)", gap: 14, alignItems: "center" }}>
                    <img src={to.qr_url} alt={`Mã QR nhận tiền của ${toName}`}
                      style={{ display: "block", width: "100%", maxHeight: wide ? "34dvh" : "28dvh", height: "auto", objectFit: "contain", borderRadius: 10, border: `1px solid ${C.line}` }} />
                    <div style={{ display: "grid", gap: 8 }}>
                      <a href={to.qr_url} download={`QR-${toName}.png`} target="_blank" rel="noopener noreferrer"
                        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "11px 10px", borderRadius: 10, boxShadow: `inset 0 0 0 1.5px ${C.line}`, color: C.ink, fontWeight: 700, fontSize: "0.875rem", textDecoration: "none", whiteSpace: "nowrap" }}>
                        <DownloadSimple size={17} weight="bold" aria-hidden="true" />Lưu ảnh QR
                      </a>
                      <div style={{ fontSize: "0.75rem", color: C.text2, lineHeight: 1.5 }}>Lưu ảnh, mở app ngân hàng, chọn quét mã QR từ ảnh trong máy.</div>
                    </div>
                  </div>
                )}
                {!to?.qr_url && !bank && (
                  <div style={{ fontSize: "0.84375rem", background: C.fill, borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }}>
                    {toName} chưa thêm mã QR hay số tài khoản. Nhắn {toName} gửi số tài khoản trong group chat, hoặc nhờ {toName} mở link này và thêm ở Ai trả ai.
                  </div>
                )}
              </div>
              <div style={{ borderTop: `1px solid ${C.line}`, background: "#fff", padding: wide ? "12px 22px 18px" : "10px 18px calc(12px + env(safe-area-inset-bottom, 0px))", display: "grid", gap: 8 }}>
                <div style={{ fontSize: "0.8125rem", background: C.attention, borderRadius: 10, padding: "7px 12px", lineHeight: 1.4 }}>
                  {bank?.bank_holder
                    ? <>App ngân hàng phải hiện tên <b>{bank.bank_holder}</b>. Khác tên thì dừng lại hỏi {toName}.</>
                    : <>Kiểm tra tên chủ tài khoản trong app ngân hàng đúng là {toName}.</>}
                </div>
                {self && (
                  <button type="button" onClick={confirmPaid} disabled={payBusy}
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", padding: 13, background: payBusy ? C.fill : C.coral, color: payBusy ? C.text2 : "#fff", border: "none", borderRadius: 12, fontWeight: 800, fontSize: "0.9375rem", cursor: payBusy ? "wait" : "pointer" }}>
                    <Check size={18} weight="bold" aria-hidden="true" />{payBusy ? "Đang ghi nhận..." : "Đánh dấu đã chuyển"}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tấm nhập / sửa khoản: trượt từ dưới lên, cả form và nút Lưu nằm gọn trong một màn hình (chỉ điện thoại) */}
      {sheetOpen && !wide && (
        <div className="scrim" onClick={closeSheet}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.45)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onClick={(e) => e.stopPropagation()}
            style={{ background: editingId ? C.attention : "#fff", width: "100%", maxWidth: 640, maxHeight: "92dvh", overflowY: "auto", borderRadius: "18px 18px 0 0", padding: "8px 16px calc(16px + env(safe-area-inset-bottom, 0px))" }}>
            <div style={{ width: 38, height: 4, borderRadius: 4, background: C.line, margin: "0 auto 8px" }} aria-hidden="true" />
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
              <h2 id="sheet-title" style={{ flex: 1, fontSize: "1.125rem", fontWeight: 800, color: C.ink }}>{editingId ? "Sửa khoản đã nhập" : "Thêm khoản mới"}</h2>
              {editingId && (
                // Xóa nằm trong chế độ sửa: danh sách gọn hơn, xóa vẫn có hộp xác nhận
                <button type="button" onClick={() => setDeleteTarget(entries.find((x) => x.id === editingId))}
                  style={{ border: "none", background: "none", color: C.orangeText, cursor: "pointer", fontSize: "0.84375rem", fontWeight: 700, padding: "8px 6px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Trash size={15} weight="bold" aria-hidden="true" />Xóa
                </button>
              )}
              <button type="button" onClick={closeSheet} aria-label="Đóng"
                style={{ border: "none", background: C.fill, color: C.ink, cursor: "pointer", borderRadius: 999, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <X size={16} weight="bold" />
              </button>
            </div>
            {entryForm}
          </div>
        </div>
      )}

      {/* Modal Trợ giúp: hướng dẫn đầy đủ, mở từ nút Trợ giúp trên header */}
      {helpOpen && (() => {
        const steps = [
          { title: "Mời cả nhóm", items: [
            "Bấm nút chia sẻ (máy tính: Mời bạn) ở góc trên để copy link, rồi dán vào group chat (Zalo, Messenger...).",
            "Ai có link đều xem và nhập được, không cần tạo tài khoản.",
            "Lần đầu mở link, chọn tên của bạn. App sẽ điền sẵn bạn là người trả và đưa phần của bạn lên đầu. Đổi lại được trong Cài đặt.",
          ] },
          { title: "Nhập khoản chi", items: [
            "Bấm nút + cam ở cuối màn hình (máy tính: khung bên phải). Mỗi người tự nhập khoản mình đã trả.",
            "Điền tên khoản, số tiền, ai trả. Mặc định chia đều cho cả nhóm, bấm vào tên để bỏ người không tham gia.",
            "Trả bằng ngoại tệ? Chọn loại tiền ở ô Tiền. Thêm tiền tệ và tỉ giá trong Cài đặt.",
            "Đánh dấu Chi trước chuyến đi cho tiền cọc, vé mua trước. Chỉ để gom riêng, không đổi cách chia.",
            "Nhập sai? Bấm vào khoản đó trong danh sách ở Chuyến đi để sửa hoặc xóa.",
          ] },
          { title: "Trả nợ giữa các thành viên", items: [
            "Khi A chuyển tiền lại cho B, mở Thêm khoản chi, chọn Trả nợ, chọn người trả và người nhận.",
            "Trả nợ không tính vào chi phí chuyến đi, chỉ làm số dư của hai người thay đổi.",
            "Nếu A trả hộ một khoản cho B (vd tiền phòng), hãy nhập là Khoản chi: A trả, chia cho B.",
          ] },
          { title: "Cuối chuyến", items: [
            "Phần của bạn luôn nằm đầu màn hình Chuyến đi: cần chuyển cho ai bao nhiêu, hoặc được nhận lại bao nhiêu. Ai trả ai cho xem cả nhóm.",
            "Người được nhận tiền nên thêm mã QR ngân hàng (chụp màn hình mã QR nhận tiền trong app ngân hàng).",
            "Người trả bấm Trả: hiện số tiền và mã QR. Chuyển xong bấm Đánh dấu đã chuyển để app ghi lại (bấm nhầm thì Hoàn tác). Luôn kiểm tra tên chủ tài khoản trong app ngân hàng trước khi chuyển.",
            "Muốn kiểm tra kỹ từng khoản? Ở cuối Ai trả ai, mở Xem chi tiết rồi Bảng chia từng khoản.",
          ] },
        ];
        const buttons = [
          ["Nút chia sẻ / Mời bạn", "Copy link chuyến đi để gửi cho cả nhóm."],
          ["··· > Cài đặt", "Đổi tên chuyến, thêm hoặc sửa tên thành viên, chọn bạn là ai, tỉ giá ngoại tệ."],
          ["··· > Lưu chuyến đi", "Không bắt buộc. Đăng nhập Google để mở lại chuyến từ trang chủ trên máy khác. Trên máy này, trang chủ đã tự nhớ các chuyến bạn mở gần đây."],
        ];
        return (
          <div onClick={() => setHelpOpen(false)}
            style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, cursor: "pointer", padding: 16 }}>
            <div role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.stopPropagation()}
              style={{ background: "#fff", borderRadius: 18, padding: 22, maxWidth: 480, width: "100%", maxHeight: "85dvh", overflowY: "auto", cursor: "default" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <h2 id="help-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink }}>Hướng dẫn dùng TripSplit</h2>
                <button onClick={() => setHelpOpen(false)} aria-label="Đóng hướng dẫn"
                  style={{ border: "none", background: "none", color: C.text2, cursor: "pointer", padding: 6, margin: -6, display: "flex" }}><X size={20} weight="bold" /></button>
              </div>
              <p style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5, marginBottom: 6 }}>
                Cả nhóm cùng nhập khoản chi qua một link chung. Cuối chuyến, app tính ai chuyển cho ai bao nhiêu, với ít lần chuyển khoản nhất.
              </p>

              {steps.map((sec, si) => (
                <section key={sec.title} style={{ marginTop: 18 }}>
                  <h3 style={{ fontSize: "0.9375rem", fontWeight: 800, color: C.ink, display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 999, background: C.selected, color: C.accText, fontSize: "0.75rem", fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{si + 1}</span>
                    {sec.title}
                  </h3>
                  <ul style={{ listStyle: "none", display: "grid", gap: 6, paddingLeft: 30 }}>
                    {sec.items.map((t) => (
                      <li key={t} style={{ fontSize: "0.84375rem", lineHeight: 1.5, color: C.ink, position: "relative" }}>
                        <span aria-hidden="true" style={{ position: "absolute", left: -14, top: 8, width: 5, height: 5, borderRadius: 9, background: C.text2 }} />
                        {t}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <section style={{ marginTop: 20, background: C.fill, borderRadius: 12, padding: "12px 14px" }}>
                <h3 style={{ fontSize: "0.9375rem", fontWeight: 800, color: C.ink, marginBottom: 8 }}>Các nút trên cùng</h3>
                <dl style={{ display: "grid", gap: 8 }}>
                  {buttons.map(([name, desc]) => (
                    <div key={name}>
                      <dt style={{ fontSize: "0.84375rem", fontWeight: 700, color: C.ink }}>{name}</dt>
                      <dd style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5 }}>{desc}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <button onClick={() => setHelpOpen(false)}
                style={{ marginTop: 18, width: "100%", padding: 12, background: C.coral, color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: "0.9375rem", cursor: "pointer" }}>
                Đã hiểu
              </button>
            </div>
          </div>
        );
      })()}

      {/* Modal Cài đặt: gộp sửa tên chuyến, quản lý thành viên, và tỉ giá vào một chỗ */}
      {settingsOpen && (
        <div onClick={closeSettings}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, cursor: "pointer", padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 18, padding: 22, maxWidth: 440, width: "100%", maxHeight: "85vh", overflowY: "auto", cursor: "default" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <h2 id="settings-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink }}>Cài đặt chuyến đi</h2>
              <button onClick={closeSettings}
                aria-label="Đóng cài đặt" style={{ border: "none", background: "none", color: C.text2, cursor: "pointer", padding: 6, margin: -6, display: "flex" }}><X size={20} weight="bold" /></button>
            </div>

            {/* --- Bạn là ai --- */}
            <h3 style={settingsHead}>Bạn là ai</h3>
            <div style={{ display: "flex", gap: "11px 7px", flexWrap: "wrap", marginBottom: 6 }}>
              {members.map((m) => (
                <button type="button" key={m.id} aria-pressed={m.id === meId} className={`chip ${m.id === meId ? "on" : ""}`} onClick={() => chooseMe(m.id)}>{m.name}</button>
              ))}
            </div>
            <div style={{ fontSize: "0.75rem", color: C.text2, marginBottom: 24 }}>
              Chỉ nhớ trên máy này. App dùng để điền sẵn người trả và đưa phần của bạn lên đầu.
            </div>

            {/* --- Tên chuyến đi --- */}
            <h3 style={settingsHead}>Tên chuyến đi</h3>
            <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
              <input className="inp" aria-label="Tên chuyến đi" value={tripNameInput} onChange={(e) => setTripNameInput(e.target.value)} style={{ flex: 1 }} />
              <button onClick={saveTripName}
                style={{ background: tripNameSaved ? C.tealText : C.coral, color: "#fff", border: "none", borderRadius: 10, padding: "0 18px", fontWeight: 700, cursor: "pointer", fontSize: "0.84375rem" }}>
                {tripNameSaved ? "Đã lưu" : "Lưu"}
              </button>
            </div>

            {/* --- Thành viên --- */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3 style={{ ...settingsHead, marginBottom: 0 }}>Thành viên</h3>
              <button onClick={openAddMember}
                style={{ border: "none", background: "none", color: C.ink, fontSize: "0.84375rem", fontWeight: 700, padding: "8px 0", cursor: "pointer" }}>
                Thêm thành viên
              </button>
            </div>
            <div style={{ marginBottom: 24 }}>
              {members.map((m) => (
                <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0" }}>
                  <span style={{ fontSize: "0.9375rem" }}>{m.name}</span>
                  <button onClick={() => openRenameMember(m)}
                    style={{ border: "none", background: "none", color: C.text2, fontSize: "0.84375rem", fontWeight: 600, padding: "8px 0", cursor: "pointer" }}>
                    Sửa tên
                  </button>
                </div>
              ))}
            </div>

            {/* --- Tỉ giá --- */}
            <h3 style={settingsHead}>Tỉ giá quy đổi ra VND</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
              {currencyList.filter((c) => c !== "VND").map((cur) => (
                <div key={cur} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.84375rem" }}>
                  <span style={{ width: 46, flexShrink: 0 }}>1 {cur} =</span>
                  <input type="number" inputMode="decimal" aria-label={`Tỉ giá 1 ${cur} ra VND`} value={ratesDraft?.[cur] ?? rates[cur]}
                    onChange={(e) => setRatesDraft({ ...ratesDraft, [cur]: e.target.value })}
                    className="inp" style={{ flex: 1 }} />
                  <span>₫</span>
                </div>
              ))}
              {ratesDraft && (
                <button onClick={() => saveRates({ ...rates, ...ratesDraft }).then((ok) => { if (ok) setRatesDraft(null); })}
                  style={{ background: C.tealText, color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", fontWeight: 700, cursor: "pointer", fontSize: "0.84375rem", alignSelf: "flex-start" }}>
                  Lưu tỉ giá
                </button>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input placeholder="Mã (vd JPY)" aria-label="Mã tiền tệ mới" value={newCur} onChange={(e) => setNewCur(e.target.value)} className="inp" style={{ flex: 1, minWidth: 90 }} />
              <input type="number" placeholder="Tỉ giá ra VND" aria-label="Tỉ giá tiền tệ mới ra VND" value={newRate} onChange={(e) => setNewRate(e.target.value)} className="inp" style={{ flex: 1, minWidth: 100 }} />
              <button onClick={addCurrency}
                style={{ background: C.coral, color: C.ink, border: "none", borderRadius: 8, padding: "8px 16px", fontWeight: 700, cursor: "pointer", fontSize: "0.84375rem", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Plus size={14} weight="bold" aria-hidden="true" />Thêm
              </button>
            </div>
            {curError && <div style={{ fontSize: "0.84375rem", color: C.ink, background: C.attention, borderRadius: 10, padding: "8px 12px", marginTop: 8 }}>{curError}</div>}
            <div style={{ fontSize: "0.75rem", color: C.text2, marginTop: 10 }}>
              Cả nhóm dùng chung các tỉ giá này. Sửa xong nhớ bấm Lưu tỉ giá.
            </div>
          </div>
        </div>
      )}

      {/* Modal thêm / sửa tên thành viên — thay cho window.prompt() xấu xí trước đây.
          Nằm trên cả modal Cài đặt (z-index cao hơn) vì được mở từ bên trong đó. */}
      {memberModal && (
        <div onClick={() => setMemberModal(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70, cursor: "pointer", padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="member-title" onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 16, padding: 20, maxWidth: 340, width: "100%", cursor: "default" }}>
            <div id="member-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink, marginBottom: 14 }}>
              {memberModal.mode === "add" ? "Thêm thành viên" : `Đổi tên "${memberModal.oldName}"`}
            </div>
            <input className="inp" autoFocus value={memberNameInput}
              placeholder={memberModal.mode === "add" ? "Tên thành viên mới" : "Tên mới"}
              onChange={(e) => setMemberNameInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitMemberModal(); }}
              style={{ marginBottom: 16 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setMemberModal(null)}
                style={{ flex: 1, background: C.fill, border: "none", color: C.ink, borderRadius: 10, padding: "10px 0", fontWeight: 600, cursor: "pointer", fontSize: "0.9375rem" }}>
                Hủy
              </button>
              <button onClick={submitMemberModal} disabled={memberBusy || !memberNameInput.trim()}
                style={{ flex: 1, background: memberBusy ? C.fill : C.coral, border: "none", color: memberBusy ? C.text2 : C.ink, borderRadius: 10, padding: "10px 0", fontWeight: 700, cursor: memberBusy ? "wait" : "pointer", fontSize: "0.9375rem" }}>
                {memberBusy ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hỏi "Bạn là ai?" lần đầu mở chuyến trên một máy. Không đóng khi bấm ra ngoài, phải chọn hoặc bấm Để sau. */}
      {askWho && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 65, padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="who-title" style={{ background: "#fff", borderRadius: 16, padding: 20, maxWidth: 360, width: "100%", maxHeight: "85vh", overflowY: "auto" }}>
            <div id="who-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink, marginBottom: 4 }}>Bạn là ai trong chuyến này?</div>
            <div style={{ fontSize: "0.84375rem", color: C.text2, lineHeight: 1.5, marginBottom: 14 }}>
              App sẽ điền sẵn tên bạn khi nhập khoản chi và đưa phần của bạn lên đầu. Chỉ nhớ trên máy này.
            </div>
            {members.map((m) => (
              <button key={m.id} onClick={() => chooseMe(m.id)}
                style={{ display: "block", width: "100%", textAlign: "left", background: C.fill, border: "none", borderRadius: 10, padding: "14px 16px", fontSize: "0.9375rem", fontWeight: 600, color: C.ink, cursor: "pointer", marginBottom: 8 }}>
                {m.name}
              </button>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
              <button onClick={openAddMember}
                style={{ border: "none", background: "none", color: C.ink, fontSize: "0.84375rem", fontWeight: 600, padding: "10px 0", cursor: "pointer", textDecoration: "underline" }}>
                Tên mình chưa có
              </button>
              <button onClick={skipWho}
                style={{ border: "none", background: "none", color: C.text2, fontSize: "0.84375rem", fontWeight: 600, padding: "10px 0", cursor: "pointer" }}>
                Để sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Xác nhận xóa: xóa thật, không khôi phục được */}
      {deleteTarget && (
        <div onClick={() => { if (!deleting) setDeleteTarget(null); }}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 72, cursor: "pointer", padding: 16 }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-title" onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 16, padding: 20, maxWidth: 340, width: "100%", cursor: "default" }}>
            <div id="delete-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink, marginBottom: 6 }}>Xóa khoản này?</div>
            <div style={{ fontSize: "0.9375rem", color: C.text2, lineHeight: 1.5, marginBottom: 16 }}>
              {deleteTarget.type === "transfer"
                ? `${nameOf(deleteTarget.payer_id)} trả nợ ${nameOf(deleteTarget.participant_ids[0])}`
                : deleteTarget.name}
              {" "}· {fmt(toVND(deleteTarget.amount, deleteTarget.currency, rates))}. Xóa rồi không khôi phục lại được.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button data-autofocus onClick={() => setDeleteTarget(null)} disabled={deleting}
                style={{ flex: 1, background: C.fill, border: "none", color: C.ink, borderRadius: 10, padding: "12px 0", fontWeight: 600, cursor: "pointer", fontSize: "0.9375rem", whiteSpace: "nowrap" }}>
                Giữ lại
              </button>
              <button onClick={confirmDelete} disabled={deleting}
                style={{ flex: 1, background: C.ink, border: "none", color: "#fff", borderRadius: 10, padding: "12px 0", fontWeight: 700, cursor: deleting ? "wait" : "pointer", fontSize: "0.9375rem", whiteSpace: "nowrap" }}>
                {deleting ? "Đang xóa..." : "Xóa khoản này"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Giải thích trước khi đưa sang đăng nhập Google */}
      {loginPrompt && (
        <div onClick={() => setLoginPrompt(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 72, cursor: "pointer", padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="login-title" onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 16, padding: 20, maxWidth: 340, width: "100%", cursor: "default" }}>
            <div id="login-title" style={{ fontWeight: 800, fontSize: "1.125rem", color: C.ink, marginBottom: 6 }}>Lưu chuyến này vào tài khoản?</div>
            <div style={{ fontSize: "0.9375rem", color: C.text2, lineHeight: 1.5, marginBottom: 16 }}>
              Bạn sẽ đăng nhập bằng Google. Sau đó chuyến này nằm trong danh sách ở trang chủ, mở lại lúc nào cũng được, kể cả khi đổi máy.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setLoginPrompt(false)}
                style={{ flex: 1, background: C.fill, border: "none", color: C.ink, borderRadius: 10, padding: "12px 0", fontWeight: 600, cursor: "pointer", fontSize: "0.9375rem", whiteSpace: "nowrap" }}>
                Để sau
              </button>
              <button onClick={startLogin}
                style={{ flex: 1, background: C.ink, border: "none", color: "#fff", borderRadius: 10, padding: "12px 0", fontWeight: 700, cursor: "pointer", fontSize: "0.9375rem", whiteSpace: "nowrap" }}>
                Đăng nhập Google
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thêm / sửa số tài khoản ngân hàng của một người */}
      {bankEdit && (
        <div onClick={() => setBankEdit(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70, cursor: "pointer", padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="bank-title" onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 18, padding: 22, maxWidth: 400, width: "100%", maxHeight: "85dvh", overflowY: "auto", cursor: "default", display: "grid", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 id="bank-title" style={{ fontWeight: 800, fontSize: "1.125rem" }}>Số tài khoản của {bankEdit.name}</h2>
              <button type="button" onClick={() => setBankEdit(null)} aria-label="Đóng"
                style={{ border: "none", background: "none", color: C.text2, cursor: "pointer", padding: 6, margin: -6, display: "flex" }}><X size={20} weight="bold" /></button>
            </div>
            <div>
              <label htmlFor="bk-name" style={fieldLabel}>Ngân hàng</label>
              <input id="bk-name" className="inp" placeholder="vd: Vietcombank, MB, Techcombank" maxLength={60} value={bankDraft.name}
                onChange={(e) => setBankDraft((d) => ({ ...d, name: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="bk-acc" style={fieldLabel}>Số tài khoản</label>
              <input id="bk-acc" className="inp" inputMode="numeric" autoComplete="off" placeholder="Chỉ gồm chữ số" maxLength={24} value={bankDraft.acc}
                onChange={(e) => setBankDraft((d) => ({ ...d, acc: e.target.value.replace(/[^\d ]/g, "") }))} />
            </div>
            <div>
              <label htmlFor="bk-holder" style={fieldLabel}>Tên chủ tài khoản <span style={{ fontWeight: 400, color: C.text2 }}>(như trong app ngân hàng)</span></label>
              <input id="bk-holder" className="inp" placeholder="vd: NGUYEN VAN AN" maxLength={80} value={bankDraft.holder}
                onChange={(e) => setBankDraft((d) => ({ ...d, holder: e.target.value }))} style={{ textTransform: "uppercase" }} />
            </div>
            <div style={{ fontSize: "0.75rem", color: C.text2, lineHeight: 1.5 }}>Ai có link chuyến đi đều thấy số này để chuyển tiền cho {bankEdit.name}.</div>
            <button type="button" onClick={() => saveBank(false)} disabled={bankBusy}
              style={{ width: "100%", padding: 12, background: bankBusy ? C.fill : C.coral, color: bankBusy ? C.text2 : "#fff", border: "none", borderRadius: 10, fontWeight: 700, fontSize: "0.9375rem", cursor: bankBusy ? "wait" : "pointer" }}>
              {bankBusy ? "Đang lưu..." : "Lưu số tài khoản"}
            </button>
            {banks[bankEdit.id] && (
              <button type="button" onClick={() => saveBank(true)} disabled={bankBusy}
                style={{ border: "none", background: "none", color: C.orangeText, fontWeight: 700, fontSize: "0.84375rem", cursor: "pointer", padding: 6 }}>
                Xóa số tài khoản
              </button>
            )}
          </div>
        </div>
      )}

      {/* Thông báo ngắn ở đáy màn hình: cố định, không đẩy nội dung. Bấm để tắt. */}
      {/* Lỗi cũng nền xanh đậm như thông báo thường (cam chỉ dành cho nút hành động), phân biệt bằng icon cảnh báo vàng */}
      {/* Vùng đọc cho trình đọc màn hình: luôn có sẵn, để thông báo mới chắc chắn được đọc */}
      <div role="status" aria-live="polite" className="sr-only">{toast && toast.kind !== "error" ? `${toast.text}${toast.action ? `. Có nút ${toast.action.label}.` : ""}` : ""}</div>
      <div role="alert" className="sr-only">{toast && toast.kind === "error" ? `${toast.text} ${toast.detail || ""}` : ""}</div>
      {toast && (
        <div onClick={() => setToast(null)} onMouseEnter={holdToast} onMouseLeave={releaseToast} onFocus={holdToast} onBlur={releaseToast}
          style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: wide || sheetOpen || pay ? "calc(20px + env(safe-area-inset-bottom, 0px))" : "calc(92px + env(safe-area-inset-bottom, 0px))", zIndex: 90, maxWidth: "calc(100% - 32px)", width: "max-content",
            background: C.ink, color: "#fff", display: "flex", alignItems: "center", gap: 12,
            borderRadius: 12, padding: "11px 16px", fontSize: "0.84375rem", fontWeight: 600, lineHeight: 1.4, cursor: "pointer" }}>
          {toast.kind === "error" && <WarningCircle size={18} weight="fill" color={C.warn} aria-hidden="true" style={{ flexShrink: 0, alignSelf: "flex-start", marginTop: 1 }} />}
          <div style={{ minWidth: 0 }}>
            <div>{toast.text}</div>
            {toast.detail && <div style={{ fontSize: "0.75rem", fontWeight: 400, marginTop: 3, wordBreak: "break-word", opacity: 0.8 }}>{toast.detail}</div>}
          </div>
          {toast.action && (
            <button type="button" onClick={(e) => { e.stopPropagation(); const run = toast.action.run; setToast(null); run(); }}
              style={{ border: "none", background: "rgba(255,255,255,.14)", color: "#fff", borderRadius: 8, padding: "7px 11px", fontWeight: 800, fontSize: "0.84375rem", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      {/* Modal phóng to QR */}
      {qrView && memberOf(qrView)?.qr_url && (
        <div onClick={() => setQrView(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.72)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, cursor: "pointer", padding: 20 }}>
          <div role="dialog" aria-modal="true" aria-label={`Mã QR của ${nameOf(qrView)}`} onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 16, padding: 20, textAlign: "center", maxWidth: 360, width: "100%", maxHeight: "calc(100dvh - 40px)", display: "flex", flexDirection: "column", cursor: "default" }}>
            <div style={{ fontWeight: 800, fontSize: "1.125rem", marginBottom: 12, flexShrink: 0 }}>Chuyển tiền cho {nameOf(qrView)}</div>
            {/* Ảnh cao (vd QR in trên thiệp) được thu nhỏ cho vừa, để tiêu đề và nút Đóng luôn nằm trong màn hình */}
            <img src={memberOf(qrView).qr_url} alt={`QR của ${nameOf(qrView)}`}
              style={{ display: "block", maxWidth: "100%", width: "auto", height: "auto", maxHeight: "100%", minHeight: 0, flex: "0 1 auto", objectFit: "contain", alignSelf: "center", borderRadius: 10 }} />
            {/* Ai có link cũng đổi được ảnh QR, nên nhắc người chuyển tự kiểm tra tên chủ tài khoản */}
            <div style={{ fontSize: "0.84375rem", color: C.ink, background: C.attention, borderRadius: 10, padding: "9px 12px", marginTop: 12, lineHeight: 1.45, textAlign: "left", flexShrink: 0 }}>
              Trước khi chuyển, kiểm tra tên chủ tài khoản trong app ngân hàng đúng là {nameOf(qrView)}.
            </div>
            <button onClick={() => setQrView(null)}
              style={{ marginTop: 14, width: "100%", padding: 10, background: C.ink, color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontSize: "0.9375rem", flexShrink: 0 }}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
