
from flask import Flask, render_template, jsonify, request
from owlready2 import get_ontology, sync_reasoner

app = Flask(__name__)
app.secret_key = "change_this_secret"

onto = get_ontology("ontology/python_its.owl").load()

with onto:
    try:
        sync_reasoner()
    except Exception:
        pass

students = {}

def get_student(sid):
    if sid not in students:
        students[sid] = {
            "xp": 0,
            "badges": [],
            "answered": {},
            "score": 0,
            "misconceptions": []
        }
    return students[sid]

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/concepts")
def api_concepts():
    concepts = []
    for c in onto.Concept.instances():
        concepts.append({
            "name": c.name,
            "prerequisiteOf": [p.name for p in c.prerequisiteOf],
            "exercises": [ex.name for ex in onto.Exercise.instances() if c in ex.hasConcept]
        })
    return jsonify(concepts)

@app.route("/api/exercise/<exname>")
def api_exercise(exname):
    ex = onto.search_one(iri=f"*{exname}")
    if not ex:
        return jsonify({"error":"not found"}), 404
    qs = []
    for q in ex.hasQuestion:
        qs.append({
            "id": q.name,
            "question": q.questionText,
            "hint": q.hasHint[0].hintText if q.hasHint else "",
            "solution": q.hasSolution[0].solutionText if q.hasSolution else "",
            "errorPatterns": [ep.errorSignature for ep in q.hasErrorPattern]
        })
    return jsonify({"exercise": ex.name, "questions": qs})

@app.route("/api/submit_answer", methods=["POST"])
def api_submit():
    data = request.json
    sid = data.get("student_id", "guest")
    qid = data.get("question_id")
    answer = data.get("answer", "")
    student = get_student(sid)

    q = onto.search_one(iri=f"*{qid}")
    if not q:
        return jsonify({"error":"question not found"}), 404

    correct = False
    if q.hasSolution:
        correct = (str(answer).strip() == str(q.hasSolution[0].solutionText).strip())
    if qid not in student["answered"]:
        student["answered"][qid] = correct
    if correct:
        student["score"] += 1
        student["xp"] += 10
    else:
        for ep in q.hasErrorPattern:
            if str(answer).strip() == str(ep.errorSignature).strip():
                student["misconceptions"].append(ep.name)
    if student["score"] >= 3 and "Bronze" not in student["badges"]:
        student["badges"].append("Bronze")
    if student["score"] >= 6 and "Silver" not in student["badges"]:
        student["badges"].append("Silver")
    if student["score"] >= 9 and "Gold" not in student["badges"]:
        student["badges"].append("Gold")

    return jsonify({
        "correct": correct,
        "xp": student["xp"],
        "score": student["score"],
        "badges": student["badges"],
        "misconceptions": student["misconceptions"]
    })

@app.route("/api/progress/<sid>")
def api_progress(sid):
    return jsonify(get_student(sid))

@app.route("/api/recommend/<sid>")
def api_recommend(sid):
    student = get_student(sid)
    recs = []
    if student["misconceptions"]:
        for ex in onto.Exercise.instances():
            for q in ex.hasQuestion:
                for ep in q.hasErrorPattern:
                    if ep.name in student["misconceptions"]:
                        recs.append(ex.name)
    else:
        for ex in onto.Exercise.instances():
            any_answered = False
            for q in ex.hasQuestion:
                if q.name in student["answered"]:
                    any_answered = True
                    break
            if not any_answered:
                recs.append(ex.name)
    return jsonify({"recommendations": recs[:5]})

if __name__ == "__main__":
    app.run(debug=True)
