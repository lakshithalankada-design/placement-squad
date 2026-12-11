import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, sendPasswordResetEmail, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, onSnapshot, serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const SQUAD_ID = "placement-squad-2027";
const $ = id => document.getElementById(id);

let currentUser = null;
let members = [];
let tasks = [];
let completions = [];
let problems = [];
let stopListeners = [];
let authMode = "login";
let booting = false;
let creatingAccount = false;

const dailyTasks = [
  { key:"python-concept", title:"Learn one Python concept", desc:"Read a short note and understand one idea. Write down 2–3 key points.", time:25, tag:"PYTHON" },
  { key:"python-practice", title:"Solve Python practice questions", desc:"Solve 2–3 beginner problems related to today's concept.", time:30, tag:"PRACTICE" },
  { key:"aptitude", title:"Aptitude practice", desc:"Attempt a few quantitative or logical reasoning questions.", time:15, tag:"APTITUDE" },
  { key:"revision", title:"Quick recall & revision", desc:"Close your notes and explain what you learned in your own words.", time:10, tag:"REVISION" }
];

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function setAuthMessage(text, error=false) {
  $("authMessage").textContent = text;
  $("authMessage").style.color = error ? "#c05c55" : "#329878";
}
function showNotice(text) {
  let el = $("appNotice");
  if (!el) {
    el = document.createElement("div");
    el.id = "appNotice";
    el.className = "app-notice";
    document.querySelector(".main").prepend(el);
  }
  el.textContent = text;
  el.classList.remove("hidden");
}
function hideNotice() { $("appNotice")?.classList.add("hidden"); }
function friendlyError(error) {
  const messages = {
    "auth/invalid-credential":"Email or password is incorrect.",
    "auth/email-already-in-use":"This email already has an account.",
    "auth/weak-password":"Use a password with at least 6 characters.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/too-many-requests":"Too many attempts. Wait a little and try again.",
    "permission-denied":"This account is not approved for the private squad yet. Ask the admin to add its UID to Firestore rules."
  };
  return messages[error.code] || error.message || "Something went wrong. Please try again.";
}
function setAuthMode(mode) {
  authMode = mode;
  $("loginTab").classList.toggle("active", mode === "login");
  $("signupTab").classList.toggle("active", mode === "signup");
  $("nameWrap").classList.toggle("hidden", mode !== "signup");
  $("authSubmit").textContent = mode === "login" ? "Log in" : "Create account";
  $("forgotBtn").classList.toggle("hidden", mode !== "login");
  setAuthMessage("");
}
$("loginTab").addEventListener("click", () => setAuthMode("login"));
$("signupTab").addEventListener("click", () => setAuthMode("signup"));

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("authSubmit").disabled = true;
  setAuthMessage(authMode === "login" ? "Signing you in…" : "Creating your account…");
  try {
    const email = $("email").value.trim();
    const password = $("password").value;
    if (authMode === "signup") {
      const name = $("displayName").value.trim();
      if (!name) throw new Error("Please enter your name.");
      creatingAccount = true;
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName:name });
      const uid = credential.user.uid;
      await signOut(auth);
      $("authForm").reset();
      setAuthMode("login");
      setAuthMessage(`Account created. Your account UID is: ${uid}. Send this UID to Lakshitha so it can be added to the private access rules before you log in.`);
      creatingAccount = false;
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    creatingAccount = false;
    setAuthMessage(friendlyError(error), true);
  } finally {
    $("authSubmit").disabled = false;
  }
});
$("forgotBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  if (!email) return setAuthMessage("Enter your email address first.", true);
  try {
    await sendPasswordResetEmail(auth, email);
    setAuthMessage("Password reset email sent. Check your inbox.");
  } catch (error) { setAuthMessage(friendlyError(error), true); }
});
$("logoutBtn").addEventListener("click", () => signOut(auth));

function clearListeners() {
  stopListeners.forEach(stop => stop());
  stopListeners = [];
}
onAuthStateChanged(auth, async user => {
  clearListeners();
  currentUser = user;
  if (creatingAccount) return;
  if (!user) {
    $("authView").classList.remove("hidden");
    document.querySelector(".app-shell").classList.add("hidden");
    return;
  }
  if (booting) return;
  booting = true;
  try {
    // The UID allowlist in Firestore rules is the actual security boundary.
    const memberRef = doc(db, "squads", SQUAD_ID, "members", user.uid);
    const memberSnap = await getDoc(memberRef);
    if (!memberSnap.exists()) {
      await setDoc(memberRef, {
        name: user.displayName || user.email.split("@")[0],
        track: "Python beginner track",
        joinedAt: serverTimestamp()
      });
    }
    $("authView").classList.add("hidden");
    document.querySelector(".app-shell").classList.remove("hidden");
    const name = user.displayName || user.email.split("@")[0];
    $("welcomeName").textContent = name;
    $("sideName").textContent = name;
    $("sideEmail").textContent = user.email;
    ["topAvatar","sideAvatar"].forEach(id => $(id).textContent = name.charAt(0).toUpperCase());
    $("todayDate").textContent = new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"}).format(new Date());
    hideNotice();
    await seedTodayTasks();
    startLiveData();
  } catch (error) {
    console.error(error);
    await signOut(auth);
    $("authView").classList.remove("hidden");
    document.querySelector(".app-shell").classList.add("hidden");
    setAuthMessage(friendlyError(error), true);
  } finally {
    booting = false;
  }
});

async function seedTodayTasks() {
  const day = todayKey();
  for (const item of dailyTasks) {
    const taskId = `daily_${day}_${item.key}`;
    const ref = doc(db, "squads", SQUAD_ID, "tasks", taskId);
    await runTransaction(db, async transaction => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) {
        transaction.set(ref, {
          title:item.title, description:item.desc, minutes:item.time, tag:item.tag,
          assignedTo:"all", dateKey:day, isDailyDefault:true,
          createdBy:currentUser.uid, createdAt:serverTimestamp()
        });
      }
    });
  }
}

function startLiveData() {
  const membersRef = collection(db, "squads", SQUAD_ID, "members");
  const tasksRef = collection(db, "squads", SQUAD_ID, "tasks");
  const completionsRef = collection(db, "squads", SQUAD_ID, "completions");
  const logsRef = collection(db, "users", currentUser.uid, "codingLogs");

  stopListeners.push(onSnapshot(membersRef, snapshot => {
    members = snapshot.docs.map(d => ({uid:d.id,...d.data()}));
    renderTeam();
    renderTasks();
    fillAssignees();
  }, handleReadError));
  stopListeners.push(onSnapshot(tasksRef, snapshot => {
    tasks = snapshot.docs.map(d => ({id:d.id,...d.data()}));
    renderTasks();
  }, handleReadError));
  stopListeners.push(onSnapshot(completionsRef, snapshot => {
    completions = snapshot.docs.map(d => ({id:d.id,...d.data()}));
    renderTasks();
    renderTeam();
  }, handleReadError));
  stopListeners.push(onSnapshot(logsRef, snapshot => {
    problems = snapshot.docs.map(d => ({id:d.id,...d.data()}));
    renderProblems();
  }, handleReadError));
}
function handleReadError(error) {
  console.error("Firestore listener error:", error);
  if (error.code === "permission-denied") showNotice("Access denied by Firestore rules. Check that this account's exact UID is in the approved three-member list and that the rules were published.");
  else showNotice("Could not sync data: " + friendlyError(error));
}
function memberName(uid) {
  if (uid === "all") return "Everyone";
  return members.find(m => m.uid === uid)?.name || "Squad member";
}
function todayTasks() {
  const day = todayKey();
  return tasks.filter(t => (t.dateKey === day || !t.dateKey) && (t.assignedTo === "all" || t.assignedTo === currentUser.uid))
    .sort((a,b) => (a.isDailyDefault === b.isDailyDefault ? String(a.title).localeCompare(String(b.title)) : a.isDailyDefault ? -1 : 1));
}
function completionFor(taskId, uid) {
  return completions.find(c => c.taskId === taskId && c.uid === uid && c.dateKey === todayKey())?.done === true;
}
function renderTasks() {
  if (!currentUser) return;
  const list = todayTasks();
  const done = list.filter(t => completionFor(t.id,currentUser.uid)).length;
  const pct = list.length ? Math.round(done/list.length*100) : 0;
  ["dashPercent","taskPercent"].forEach(id => { if ($(id)) $(id).textContent = pct+"%"; });
  ["dashDone","taskDone"].forEach(id => { if ($(id)) $(id).textContent = done; });
  ["dashProgress","taskProgress","teamYouBar","youMiniBar"].forEach(id => { if ($(id)) $(id).style.width = pct+"%"; });
  if ($("youMiniPct")) $("youMiniPct").textContent = pct+"%";
  if ($("teamYouDone")) $("teamYouDone").textContent = `${done}/${list.length}`;
  if ($("leaderScore")) $("leaderScore").textContent = `${done} tasks`;
  $("taskList").innerHTML = list.map(t => {
    const isDone = completionFor(t.id,currentUser.uid);
    const canManage = t.createdBy === currentUser.uid && !t.isDailyDefault;
    return `<article class="task-card ${isDone?"completed":""}">
      <button class="task-check" data-toggle="${escapeHtml(t.id)}" aria-pressed="${isDone}" aria-label="Toggle completion">✓</button>
      <div class="task-copy"><strong>${escapeHtml(t.title)}</strong><p>${escapeHtml(t.description||"")}</p></div>
      <span class="task-category">${escapeHtml(t.tag||"TASK")}</span><span class="task-time">${Number(t.minutes)||0} min</span>
      ${canManage?`<span class="task-manage"><button type="button" data-edit="${escapeHtml(t.id)}">Edit</button><button type="button" data-delete="${escapeHtml(t.id)}">Delete</button></span>`:""}
    </article>`;
  }).join("") || '<div class="empty-state">No tasks for today. Add one to get started.</div>';
  const focus = list.slice(0,4);
  $("focusList").innerHTML = focus.map(t => {
    const isDone=completionFor(t.id,currentUser.uid);
    return `<div class="focus-row"><span class="check-dot ${isDone?"done":""}">${isDone?"✓":""}</span><div class="focus-copy"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml((t.tag||"task").toLowerCase())}</small></div><span class="duration">${Number(t.minutes)||0} min</span></div>`;
  }).join("") || '<div class="empty-state">Your daily tasks will appear here.</div>';
  renderLeaderboard();
}
function renderTeam() {
  if (!currentUser) return;
  const dayTasks = tasks.filter(t => t.dateKey === todayKey() || !t.dateKey);
  const palette = ["avatar-blue","avatar-violet","avatar-orange"];
  $("teamGrid").innerHTML = members.map((m,i) => {
    const ownTasks = dayTasks.filter(t => t.assignedTo === "all" || t.assignedTo === m.uid);
    const done = ownTasks.filter(t => completionFor(t.id,m.uid)).length;
    const pct = ownTasks.length ? Math.round(done/ownTasks.length*100) : 0;
    const isYou = m.uid === currentUser.uid;
    return `<article class="member-card"><div class="member-card-top"><span class="avatar ${palette[i%3]} large">${escapeHtml((m.name||"M").charAt(0).toUpperCase())}</span><span class="${isYou?"you-pill":"status-pill"}">${isYou?"YOU":"SQUAD MEMBER"}</span></div><h3>${escapeHtml(m.name||"Member")}</h3><p>${escapeHtml(m.track||"Python beginner track")}</p><div class="member-metric"><strong>${done}/${ownTasks.length}</strong><span>tasks today</span></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><small>Shared daily progress · ${pct}%</small></article>`;
  }).join("") || '<div class="empty-state">Your squad members will appear here when they join.</div>';
  $("teamMiniList").innerHTML = members.map((m,i) => {
    const ownTasks=dayTasks.filter(t=>t.assignedTo==="all"||t.assignedTo===m.uid);
    const done=ownTasks.filter(t=>completionFor(t.id,m.uid)).length;
    const pct=ownTasks.length?Math.round(done/ownTasks.length*100):0;
    return `<div class="team-mini"><span class="avatar ${palette[i%3]}">${escapeHtml((m.name||"M").charAt(0).toUpperCase())}</span><div class="member-info"><strong>${escapeHtml(m.name||"Member")} ${m.uid===currentUser.uid?'<small>YOU</small>':""}</strong><div class="mini-track"><i style="width:${pct}%"></i></div></div><b>${pct}%</b></div>`;
  }).join("") || '<div class="empty-state">Waiting for your squad members to join.</div>';
  renderLeaderboard();
}
function renderLeaderboard() {
  if (!currentUser || !$("leaderboardRows")) return;
  const dayTasks=tasks.filter(t=>t.dateKey===todayKey()||!t.dateKey);
  const rows=members.map(m=>{
    const own=dayTasks.filter(t=>t.assignedTo==="all"||t.assignedTo===m.uid);
    const done=own.filter(t=>completionFor(t.id,m.uid)).length;
    return {m,done,total:own.length};
  }).sort((a,b)=>b.done-a.done);
  $("leaderboardRows").innerHTML=rows.map((r,i)=>`<div class="leader-row ${i===0?"first":""}"><span class="rank">${String(i+1).padStart(2,"0")}</span><span class="avatar ${["avatar-blue","avatar-violet","avatar-orange"][i%3]}">${escapeHtml((r.m.name||"M").charAt(0).toUpperCase())}</span><div class="leader-name"><strong>${escapeHtml(r.m.name||"Member")}${r.m.uid===currentUser.uid?" (YOU)":""}</strong><small>${r.done} of ${r.total} tasks completed today</small></div><strong class="leader-score">${r.done} tasks</strong></div>`).join("") || '<div class="empty-state">The leaderboard will appear when squad members join.</div>';
}
function fillAssignees() {
  if (!$("assignTo") || !currentUser) return;
  $("assignTo").innerHTML = `<option value="all">Everyone</option>` + members.map(m=>`<option value="${m.uid}">${escapeHtml(m.name||"Member")}${m.uid===currentUser.uid?" (you)":""}</option>`).join("");
}
$("taskList").addEventListener("click", async event => {
  const toggle=event.target.closest("[data-toggle]");
  const edit=event.target.closest("[data-edit]");
  const del=event.target.closest("[data-delete]");
  try {
    if (toggle) {
      const taskId=toggle.dataset.toggle;
      const done=!completionFor(taskId,currentUser.uid);
      const completionId=`${taskId}_${currentUser.uid}`;
      await setDoc(doc(db,"squads",SQUAD_ID,"completions",completionId),{
        taskId,uid:currentUser.uid,done,dateKey:todayKey(),updatedAt:serverTimestamp()
      });
    } else if (edit) {
      const task=tasks.find(t=>t.id===edit.dataset.edit);
      const title=prompt("Update task title:",task?.title||"");
      if (title?.trim()) await updateDoc(doc(db,"squads",SQUAD_ID,"tasks",task.id),{title:title.trim()});
    } else if (del) {
      if (confirm("Delete this task for the squad?")) await deleteDoc(doc(db,"squads",SQUAD_ID,"tasks",del.dataset.delete));
    }
  } catch(error) { showNotice(friendlyError(error)); }
});
$("addTaskBtn").addEventListener("click",()=>{$("taskDialog").showModal();fillAssignees();});
function closeTaskDialog() { $("taskDialog").close(); }
$("closeTaskDialog").addEventListener("click",closeTaskDialog);
$("cancelTask").addEventListener("click",closeTaskDialog);
$("taskForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const title=$("newTaskTitle").value.trim();
  if (!title) return;
  try {
    await addDoc(collection(db,"squads",SQUAD_ID,"tasks"),{
      title,description:$("newTaskDesc").value.trim(),assignedTo:$("assignTo").value,
      minutes:Number($("newTaskMinutes").value)||25,tag:"CUSTOM",dateKey:todayKey(),
      createdBy:currentUser.uid,createdAt:serverTimestamp()
    });
    $("taskForm").reset();closeTaskDialog();
  } catch(error) { showNotice(friendlyError(error)); }
});

function renderProblems() {
  $("problemCount").textContent = problems.length ? `${problems.length} problem${problems.length===1?"":"s"} logged` : "No problems logged yet";
  $("problemLog").innerHTML = problems.length ? problems.map(p=>`<div class="problem-entry"><span class="stat-icon blue-soft">⌘</span><div><strong>${escapeHtml(p.name)}</strong><small>${escapeHtml(p.topic)}</small></div><span class="difficulty">${escapeHtml(p.level)}</span></div>`).join("") : '<div class="empty-state">Your solved problems will show up here.</div>';
}
$("codingForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try {
    await addDoc(collection(db,"users",currentUser.uid,"codingLogs"),{
      name:$("problemName").value.trim(),topic:$("problemTopic").value,
      level:$("problemDifficulty").value,createdAt:serverTimestamp()
    });
    $("codingForm").reset();
  } catch(error) { showNotice(friendlyError(error)); }
});

function showPage(name) {
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+name));
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
  const active=document.querySelector(`.nav-link[data-page="${name}"]`);
  $("crumbName").textContent=active?active.textContent.trim():name;
  $("sidebar").classList.remove("open");
  window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll(".nav-link").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.go)));
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("todayDate").textContent=new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"}).format(new Date());
