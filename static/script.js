
let studentId = "guest";
let concepts = [];
let currentExercise = null;
let currentQuestionIndex = 0;
let currentQuestions = [];

document.getElementById("setStudent").onclick = () => {
    const val = document.getElementById("studentId").value.trim();
    if (val) {
        studentId = val;
        document.getElementById("playerName").innerText = val;
        loadProgress();
        loadRecs();
    }
};

fetch("/api/concepts").then(r=>r.json()).then(data=>{
    concepts = data;
    renderConceptList();
    drawGraph();
    loadRecs();
});

function renderConceptList(){
    const container = document.getElementById("conceptList");
    container.innerHTML = "";
    concepts.forEach(c=>{
        const d = document.createElement("div");
        d.className = "concept-item";
        d.innerText = c.name;
        d.onclick = ()=> showConcept(c.name);
        container.appendChild(d);
    });
}

function drawGraph(){
    const nodes = concepts.map(c=>({id:c.name,label:c.name}));
    const edges = [];
    concepts.forEach(c=>{
        c.prerequisiteOf.forEach(t=>{
            edges.push({from:c.name,to:t, arrows:'to'});
        });
    });
    const container = document.getElementById('ontologyGraph');
    const data = { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(edges) };
    const options = { physics: { stabilization: false }, layout:{ improvedLayout:true } };
    const network = new vis.Network(container, data, options);
    network.on("click", params => {
        if(params.nodes.length>0) showConcept(params.nodes[0]);
    });
}

function showConcept(name){
    const c = concepts.find(x=>x.name===name);
    document.getElementById("conceptDesc").innerHTML = `<h4>${c.name}</h4>
        <div class="small">Prerequisite for: ${c.prerequisiteOf.join(", ") || "None"}</div>`;
    const exList = document.getElementById("exercisesList");
    exList.innerHTML = "";
    c.exercises.forEach(exName=>{
        const btn = document.createElement("button");
        btn.className = "ex-btn";
        btn.innerText = exName;
        btn.onclick = ()=> loadExercise(exName);
        exList.appendChild(btn);
    });
}

function loadExercise(exName){
    fetch(`/api/exercise/${exName}`).then(r=>r.json()).then(data=>{
        currentExercise = data;
        currentQuestions = data.questions;
        currentQuestionIndex = 0;
        showQuestion();
    });
}

function showQuestion(){
    if(!currentQuestions.length) {
        document.getElementById("quizArea").innerText = "No questions.";
        return;
    }
    const q = currentQuestions[currentQuestionIndex];
    const area = document.getElementById("quizArea");
    area.innerHTML = `<div><strong>${currentExercise.exercise}</strong></div>
      <pre>${q.question}</pre>
      <input id="answer" placeholder="Type your answer here" style="width: 100%; padding:8px; margin-top:8px;">
      <div style="margin-top:8px;">
        <button id="submitBtn">Submit</button>
        <button id="hintBtn">Show Hint</button>
        <button id="nextBtn">Next</button>
      </div>
      <div id="feedbackArea"></div>
      <div class="small">Hint: <span id="hintText">hidden</span></div>`;
    document.getElementById("submitBtn").onclick = ()=> submitAnswer(q.id);
    document.getElementById("hintBtn").onclick = ()=> {
        document.getElementById("hintText").innerText = q.hint || "No hint available";
    };
    document.getElementById("nextBtn").onclick = ()=> {
        currentQuestionIndex++;
        if(currentQuestionIndex >= currentQuestions.length){
            document.getElementById("quizArea").innerHTML = "<div class='small'>End of exercise. Try another one!</div>";
        } else showQuestion();
    };
}

function submitAnswer(qid){
    const ans = document.getElementById("answer").value;
    fetch("/api/submit_answer", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({student_id: studentId, question_id: qid, answer: ans})
    }).then(r=>r.json()).then(res=>{
        const f = document.getElementById("feedbackArea");
        if(res.correct){
            f.innerHTML = `<div class="feedback correct">Correct! +10 XP</div>`;
        } else {
            f.innerHTML = `<div class="feedback incorrect">Incorrect. ${res.misconceptions && res.misconceptions.length ? "Possible misconception detected." : ""}</div>`;
        }

        document.getElementById("xpText").innerText = `XP: ${res.xp}`;
        const xpPct = Math.min(100, (res.xp % 100));
        document.getElementById("xpFill").style.width = xpPct + "%";
        
        const bdiv = document.getElementById("badges");
        bdiv.innerHTML = "";
        (res.badges || []).forEach(b=>{
            const el = document.createElement("div"); el.className="badge"; el.innerText = b;
            bdiv.appendChild(el);
        });
    });
}

function loadProgress(){
    fetch(`/api/progress/${studentId}`).then(r=>r.json()).then(p=>{
        document.getElementById("xpText").innerText = `XP: ${p.xp || 0}`;
        document.getElementById("xpFill").style.width = `${(p.xp || 0) % 100}%`;
        const bdiv = document.getElementById("badges");
        bdiv.innerHTML = "";
        (p.badges || []).forEach(b=>{
            const el = document.createElement("div"); el.className="badge"; el.innerText = b;
            bdiv.appendChild(el);
        });
    });
}

document.getElementById("refreshRec").onclick = loadRecs;

function loadRecs(){
    fetch(`/api/recommend/${studentId}`).then(r=>r.json()).then(d=>{
        const rc = document.getElementById("recs");
        rc.innerHTML = "";
        if(d.recommendations && d.recommendations.length){
            d.recommendations.forEach(ex=>{
                const el = document.createElement("div");
                el.innerText = ex;
                el.style.cursor = "pointer";
                el.onclick = ()=> loadExercise(ex);
                rc.appendChild(el);
            });
        } else rc.innerText = "No recommendations yet.";
    });
}
