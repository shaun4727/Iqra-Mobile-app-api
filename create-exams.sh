#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:4000}"
IDENTIFIER="${IDENTIFIER:-ADM-001}"
PASSWORD="${PASSWORD:-Admin@1234}"
SESSION_ID="${SESSION_ID:-cmxj5baj60003gfg5wi03bhs7}"
OUT_FILE="${OUT_FILE:-exams-created.json}"

LOGIN_RES=$(curl -sS -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"identifier\":\"${IDENTIFIER}\",\"password\":\"${PASSWORD}\"}")

TOKEN=$(printf '%s' "$LOGIN_RES" | node -e "
  const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
  const t = d.data?.accessToken ?? d.accessToken ?? '';
  if (!t) process.exit(1);
  process.stdout.write(t);
" 2>/dev/null || true)

if [ -z "$TOKEN" ]; then
  echo "Login failed:" >&2
  echo "$LOGIN_RES" >&2
  exit 1
fi

echo "Authenticated successfully. Creating exams for all 11 classes..."
echo "[]" > "$OUT_FILE"

create_exam_for_class() {
  local CLASS_ID="$1"
  local CLASS_LABEL="$2"
  local NAME_BN="$3"
  local NAME_EN="$4"
  local SUBJECTS_JSON="$5"

  local PAYLOAD
  PAYLOAD=$(node -e "
    const payload = {
      sessionId: process.argv[1],
      classId: process.argv[2],
      nameBn: process.argv[3],
      nameEn: process.argv[4],
      subjects: JSON.parse(process.argv[5])
    };
    console.log(JSON.stringify(payload));
  " "$SESSION_ID" "$CLASS_ID" "$NAME_BN" "$NAME_EN" "$SUBJECTS_JSON")

  local RES
  RES=$(curl -sS -X POST "$BASE_URL/api/exams" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD")

  node -e "
    const fs = require('fs');
    const [label, classId, outFile] = process.argv.slice(1);
    const raw = fs.readFileSync(0, 'utf8');
    let parsed;
    try { parsed = JSON.parse(raw); } catch { parsed = { raw }; }
    const created = parsed.data ?? parsed;
    if (parsed.success && created?.id) {
      const list = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      list.push({
        classLabel: label,
        classId,
        examId: created.id,
        nameEn: created.nameEn,
        nameBn: created.nameBn
      });
      fs.writeFileSync(outFile, JSON.stringify(list, null, 2));
      console.log('[OK] ' + label + ' -> EXAM_ID=' + created.id);
    } else {
      console.error('[FAIL] ' + label + ' -> ' + JSON.stringify(parsed));
    }
  " "$CLASS_LABEL" "$CLASS_ID" "$OUT_FILE" <<< "$RES"
}

# 1. Class 1 (English Version)
create_exam_for_class \
  "cmy06xitw00220mg5f9gg0duj" \
  "Class 1 (EV)" \
  "বার্ষিক পরীক্ষা ২০২৬ (প্রথম - ইংরেজি ভার্সন)" \
  "Annual Exam 2026 (Class 1 English Version)" \
  '[
    {"subjectId":"cmy2ib9c2000e06g5ict6805k","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9do000f06g5pjswy75b","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9f7000g06g577hl7cup","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9gq000h06g5apg16ocm","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9i8000i06g5xk2g7v9x","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9jw000j06g57t1i9j1s","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9lb000k06g5j0ww3xm2","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9mu000l06g5fyj5kg83","fullMarks":100,"passMarks":33}
  ]'

# 2. Class 1 (Bangla Version)
create_exam_for_class \
  "cmy06ych000230mg5qup67mxl" \
  "Class 1 (BV)" \
  "বার্ষিক পরীক্ষা ২০২৬ (প্রথম - বাংলা ভার্সন)" \
  "Annual Exam 2026 (Class 1 Bangla Version)" \
  '[
    {"subjectId":"cmy2ib9o9000m06g5sm7mbd8h","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9pv000n06g514vl7iw0","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9re000o06g5zqvh1l0w","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9sx000p06g5kz0ssa0k","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9uh000q06g5f0uw1jpd","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9w4000r06g5yq9bcabw","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ib9xm000s06g5amsfq8nv","fullMarks":100,"passMarks":33}
  ]'

# 3. Class 2
create_exam_for_class \
  "cmy074xj7002c0mg539zf9fww" \
  "Class 2" \
  "বার্ষিক পরীক্ষা ২০২৬ (দ্বিতীয়)" \
  "Annual Exam 2026 (Class 2)" \
  '[
    {"subjectId":"cmy2ib9zb000t06g5nh38zz3q","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba0u000u06g5rj41wemd","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba2c000v06g5gzl5pbsu","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba3u000w06g5zg80p1es","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba5e000x06g5pbm2e43m","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba71000y06g551abr0x0","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2iba8n000z06g5df08r5h5","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibaaa001006g52isssj5x","fullMarks":100,"passMarks":33}
  ]'

# 4. Play
create_exam_for_class \
  "cmy0711i300240mg5lvzgpvfj" \
  "Play" \
  "বার্ষিক পরীক্ষা ২০২৬ (প্লে)" \
  "Annual Exam 2026 (Play)" \
  '[
    {"subjectId":"cmy2ibabr001106g5n9vcr53q","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibada001206g5dqcjwa3f","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibaeq001306g5zh2mg4y0","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibag9001406g5m8ka19du","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibahv001506g5b6zmmy46","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibajh001606g5hlfpwq7y","fullMarks":100,"passMarks":33}
  ]'

# 5. Play B
create_exam_for_class \
  "cmy073ma500250mg56acxgukk" \
  "Play B" \
  "বার্ষিক পরীক্ষা ২০২৬ (প্লে বি)" \
  "Annual Exam 2026 (Play B)" \
  '[
    {"subjectId":"cmy2ibal0001706g5o5torb9h","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibami001806g5blshrpdw","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibao9001906g5y56lsykr","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibaqr001a06g5yjlnzwc6","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibatg001b06g5pr1hn8w9","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibav1001c06g543b5gs8v","fullMarks":100,"passMarks":33}
  ]'

# 6. Nursery (English Version)
create_exam_for_class \
  "cmy073n0100260mg55fy5kdlf" \
  "Nursery (EV)" \
  "বার্ষিক পরীক্ষা ২০২৬ (নার্সারি - ইংরেজি ভার্সন)" \
  "Annual Exam 2026 (Nursery English Version)" \
  '[
    {"subjectId":"cmy2ibawp001d06g5ea3fl156","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibayb001e06g5qyvgb76q","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibazu001f06g5z5c7sq6s","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibb1j001g06g5yrdrxhyv","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibb36001h06g5war5lm4n","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibb4u001i06g5y3dmhjcx","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibb6j001j06g5oxzixq65","fullMarks":100,"passMarks":33}
  ]'

# 7. Nursery (Bangla Version)
create_exam_for_class \
  "cmy073n9h00270mg5rz62i18l" \
  "Nursery (BV)" \
  "বার্ষিক পরীক্ষা ২০২৬ (নার্সারি - বাংলা ভার্সন)" \
  "Annual Exam 2026 (Nursery Bangla Version)" \
  '[
    {"subjectId":"cmy2ibb8a001k06g5wszhil4o","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibb9t001l06g5kja22kv2","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbbi001m06g5re0in8d8","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbdz001n06g5veer0r3q","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbg4001o06g5ijwu2qzg","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbhu001p06g5e2o5cu62","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbjk001q06g5pgmuwgo8","fullMarks":100,"passMarks":33}
  ]'

# 8. Class 3
create_exam_for_class \
  "cmy073nl000280mg59hlqssxb" \
  "Class 3" \
  "বার্ষিক পরীক্ষা ২০২৬ (তৃতীয়)" \
  "Annual Exam 2026 (Class 3)" \
  '[
    {"subjectId":"cmy2ibbl2001r06g56mbbwjb8","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbmo001s06g5nyitnka5","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbo7001t06g5u60vwfb3","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbpq001u06g5w5nijt7w","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbra001v06g50ix02ydh","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbss001w06g5emzya929","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbuc001x06g5u2yk1nki","fullMarks":100,"passMarks":33}
  ]'

# 9. Class 5
create_exam_for_class \
  "cmy073nvb00290mg5n8457p1v" \
  "Class 5" \
  "বার্ষিক পরীক্ষা ২০২৬ (পঞ্চম)" \
  "Annual Exam 2026 (Class 5)" \
  '[
    {"subjectId":"cmy2ibbvy001y06g5pxcbxme2","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbxi001z06g51drpoid5","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibbz2002006g57ly8mf4n","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc0k002106g5dndjlte8","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc22002206g53anvc7vn","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc3l002306g5te01ldsj","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc55002406g5byo52h13","fullMarks":100,"passMarks":33}
  ]'

# 10. Class 6
create_exam_for_class \
  "cmy074d20002a0mg5bkdt7ekj" \
  "Class 6" \
  "বার্ষিক পরীক্ষা ২০২৬ (ষষ্ঠ)" \
  "Annual Exam 2026 (Class 6)" \
  '[
    {"subjectId":"cmy2ibc6s002506g5aaq8fh1c","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc8b002606g5i5slxbfd","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibc9r002706g5pdbabdk5","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcbc002806g58ez7w5tm","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibccy002906g5w9xef2xf","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcek002a06g51lo5ctie","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcg6002b06g5j5jdbxer","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibchs002c06g57cttn3rk","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcjh002d06g5kzpvce9a","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcl3002e06g5khywnb1y","fullMarks":100,"passMarks":33}
  ]'

# 11. Class 7
create_exam_for_class \
  "cmy074dpk002b0mg5cjff0omb" \
  "Class 7" \
  "বার্ষিক পরীক্ষা ২০২৬ (সপ্তম)" \
  "Annual Exam 2026 (Class 7)" \
  '[
    {"subjectId":"cmy2ibcml002f06g5ebr4dabo","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibco8002g06g51it3kp66","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcpu002h06g55kafyb4m","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcri002i06g53vls5nbh","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcsz002j06g5ighyiizx","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcuj002k06g51mdxjrdx","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcw2002l06g5jovynty6","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcxp002m06g51uojwzg8","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibcz7002n06g5tiu39mvf","fullMarks":100,"passMarks":33},
    {"subjectId":"cmy2ibd0t002o06g5pa5ygl52","fullMarks":100,"passMarks":33}
  ]'

echo "Saved all created exam IDs to $OUT_FILE"