#!/usr/bin/env python3
"""Mechanical checks for a reel script (lines.txt: `shot_id|spoken text` per line).

Usage:
  python3 reelkit/insights/grade_script.py reels/<name>/lines.txt [--wpm 255]

Prints word counts, estimated duration, words per shot, the hook, beat markers, resets,
callbacks/repeats and lines that probably carry no picture. These are hints for the
rubric in library/PLAYBOOK.md, not a score: they can't tell funny from flat.
No network, no API calls. build_features.py imports the text helpers from here.
"""
import argparse, os, re, sys
from collections import Counter

STOP = set("""a an the and or but so if then than that this these those to of in on at by for with from into onto
off out up down over under again is are was were be been being am do does did done have has had having it its it's
i me my mine you your yours you're he him his she her hers we us our they them their there here what which who whom
whose when where why how all any each every some no not nor only own same too very just can will would should could
may might must shall as about because while until till also even still yet now one ones get gets got go goes going
went gone just like really thing things way lot bit kind sort i'm i'll you'll it'll he's she's they're we're don't
doesn't didn't can't won't isn't aren't wasn't weren't that's what's there's let's oh okay ok yeah""".split())

# verbs/nouns that rarely put a picture on screen by themselves
WEAK = set("""decide decides decided think thinks thought know knows knew want wants wanted need needs needed feel feels
felt try tries tried start starts started make makes made realize realizes realized seem seems seemed become becomes
became happen happens happened say says said tell tells told see sees saw look looks looked keep keeps kept give gives
gave take takes took come comes came find finds found use uses used work works worked call calls called life time day
days thing stuff something everything nothing anything someone everyone nobody people person guy situation problem
idea plan reason fact moment point part kind stuff way normal good bad great nice fine big small real whole""".split())

# everyday actions: fine as a setup, boring as a beat unless the next words twist them
MUNDANE = re.compile(r"\b(walk|walks|go home|goes home|lock|locks|sit|sits|eat|eats|sleep|sleeps|wait|waits|buy|buys|"
                     r"get a job|gets a job|safe job|go to work|goes to work|go to school|goes to school|clean|cleans|"
                     r"watch tv|watches tv|text|texts|call|calls|order|orders|pay|pays|study|studies)\b", re.I)

PROFANITY = re.compile(r"\b(fuck\w*|shit\w*|bitch\w*|ass|asshole|damn\w*|goddamn\w*|motherfuck\w*|piss\w*|dick\w*|hell)\b", re.I)
RULE_FRAME = re.compile(r"^\s*(in (this|my|our) (town|world|city|school|house|family|country)|in [A-Z][a-z]+ (Valley|Town|City))", re.I)
TURN_WORDS = re.compile(r"\b(wait|but|until|then|suddenly|instead|except|turns out|now)\b", re.I)
BEAT_START = re.compile(r"^\s*(so|now|then|wait|but|until|new|final|next|and then|that's when|one (day|night|morning)|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b", re.I)
NUMBER = re.compile(r"\b(\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|nineteen)\b", re.I)


def tokens(s):
    return re.findall(r"[A-Za-z0-9']+", s)


def content_words(s):
    return [w.lower() for w in tokens(s) if w.lower() not in STOP and len(w) > 1]


def sentences(text):
    parts = re.split(r'(?<=[.!?])\s+', text.strip())
    return [p for p in parts if tokens(p)]


def proper_nouns(s):
    t = tokens(s)
    return [w for i, w in enumerate(t) if i > 0 and w[0].isupper() and w.lower() not in STOP and w not in ('I',)]


def image_words(s):
    """content words that are not weak/abstract: a rough 'is there a picture here' proxy"""
    return [w for w in content_words(s) if w not in WEAK]


def no_image(s):
    """True when a line has <=1 picture word and no number or proper noun."""
    return len(image_words(s)) <= 1 and not NUMBER.search(s) and not proper_nouns(s)


def mundane(s):
    """everyday action with no number, no name and <=2 picture words: a likely 'boring beat'"""
    return bool(MUNDANE.search(s)) and not NUMBER.search(s) and not proper_nouns(s) and len(image_words(s)) <= 3


def ngrams(ws, n):
    return [' '.join(ws[i:i + n]) for i in range(len(ws) - n + 1)]


def repeats(lines, n=2, min_count=2):
    """content-word n-grams that recur across different lines (callbacks, refrains)"""
    seen = Counter()
    for ln in lines:
        for g in set(ngrams(content_words(ln), n)):
            seen[g] += 1
    return {g: c for g, c in seen.items() if c >= min_count}


def callback_overlap(first, last_lines):
    """content words of the hook that come back in the last lines"""
    a = set(content_words(first)) - WEAK
    b = set(w for ln in last_lines for w in content_words(ln))
    return sorted(a & b)


def text_metrics(text, lines=None):
    """metrics shared by grade_script and build_features. `lines` = shot lines if known."""
    sents = sentences(text)
    ws = tokens(text)
    n = max(len(ws), 1)
    lw = [w.lower() for w in ws]
    hook = sents[0] if sents else ''
    unit = lines if lines else sents
    tail = unit[-3:] if unit else []
    m = {
        'words': len(ws),
        'sentences': len(sents),
        'avg_sentence_words': round(len(ws) / max(len(sents), 1), 1),
        'you_per100': round(100 * sum(w in ('you', 'your', "you're", 'yourself') for w in lw) / n, 1),
        'i_per100': round(100 * sum(w in ('i', 'me', 'my', "i'm", "i'd", "i'll") for w in lw) / n, 1),
        'profanity_per100': round(100 * len(PROFANITY.findall(text)) / n, 2),
        'numbers_per100': round(100 * len(NUMBER.findall(text)) / n, 1),
        'wait_count': len(re.findall(r'\bwait\b', text, re.I)),
        'turn_words_per100': round(100 * len(TURN_WORDS.findall(text)) / n, 1),
        'questions': text.count('?'),
        'hook': hook,
        'hook_words': len(tokens(hook)),
        'hook_rule_frame': int(bool(RULE_FRAME.search(hook))),
        'hook_whatif': int(bool(re.match(r'\s*what if', hook, re.I))),
        'hook_you': int(bool(re.search(r"\byou(r|'re)?\b", hook, re.I))),
        'hook_number': int(bool(NUMBER.search(hook))),
        'hook_question': int('?' in hook),
        'hook_proper_noun': int(bool(proper_nouns(hook))),
        'last_line': unit[-1] if unit else '',
        'callback_words': ' '.join(callback_overlap(hook, tail)),
        'repeat_bigrams': len(repeats(unit, 2)),
        'no_image_share': round(sum(no_image(s) for s in unit) / max(len(unit), 1), 2),
        'mundane_share': round(sum(mundane(s) for s in unit) / max(len(unit), 1), 2),
        'beat_markers': sum(bool(BEAT_START.match(s)) for s in unit),
    }
    return m


def read_lines(path):
    out = []
    for raw in open(path):
        raw = raw.strip()
        if not raw or raw.startswith('#'):
            continue
        sid, _, txt = raw.partition('|')
        out.append((sid.strip(), txt.strip() if txt else sid.strip()))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('lines')
    ap.add_argument('--wpm', type=float, default=255)
    a = ap.parse_args()
    shots = read_lines(a.lines)
    texts = [t for _, t in shots]
    full = ' '.join(texts)
    m = text_metrics(full, texts)
    secs = m['words'] / a.wpm * 60
    per = [len(tokens(t)) for t in texts]
    print(f"{a.lines}: {len(shots)} shots, {m['words']} words, ~{secs:.0f} s at {a.wpm:.0f} wpm")
    print(f"  words/shot avg {sum(per)/len(per):.1f}, max {max(per)}  (~{max(per)/a.wpm*60:.1f} s on the longest shot)")
    hs = m['hook_words'] / a.wpm * 60
    print(f"\nHOOK ({m['hook_words']} words, ~{hs:.1f} s{'  <- over 4 s' if hs > 4 else ''}): {m['hook']}")
    flags = [k for k in ('hook_rule_frame', 'hook_whatif', 'hook_you', 'hook_number', 'hook_question', 'hook_proper_noun') if m[k]]
    print('  has:', ', '.join(f.replace('hook_', '') for f in flags) or 'none of rule-frame/what-if/you/number/question/name')
    print(f"\nPACE: you/100w {m['you_per100']}, I/100w {m['i_per100']}, numbers/100w {m['numbers_per100']}, "
          f"profanity/100w {m['profanity_per100']}, avg sentence {m['avg_sentence_words']} words")
    print(f"BEATS: {m['beat_markers']} lines open with a beat marker (So/Now/Then/Wait/But/New/Final...), "
          f"{m['wait_count']} 'wait' resets -> ~{secs/max(m['beat_markers'],1):.1f} s per marked beat")
    reps = repeats(texts, 2)
    print(f"CALLBACKS: hook words back in the last 3 lines: {m['callback_words'] or 'none'}")
    if reps:
        print('  recurring 2-word phrases:', '; '.join(f'"{g}" x{c}' for g, c in sorted(reps.items(), key=lambda x: -x[1])[:8]))
    last = m['last_line']
    cta = 'question' if '?' in last else ('comment-word' if re.search(r'\bcomment\b', last, re.I) else 'none')
    print(f"ENDING: \"{last}\"  (cta: {cta})")
    print('\nLINES (! = probably no picture: <=1 concrete word, no number, no name; '
          '~ = everyday action with nothing odd in it; long = over 16 words)')
    for (sid, t), n in zip(shots, per):
        mark = '!' if no_image(t) else ('~' if mundane(t) else ' ')
        lng = ' long' if n > 16 else ''
        print(f"  {mark} {sid:12s} {n:2d}w{lng}  {t}")
    notes = os.path.join(os.path.dirname(os.path.abspath(a.lines)), 'script_notes.md')
    if not (os.path.exists(notes) and '## Premises' in open(notes).read()):
        print("\nWARN: no '## Premises' section in script_notes.md: generate and score 10 premises first (script_lab steps 2-3).")
    print(f"\n{sum(no_image(t) for t in texts)} lines '!', {sum(mundane(t) and not no_image(t) for t in texts)} lines '~' of {len(texts)}. "
          "Fix: put a thing we can see, a number, or a consequence in the same line.")


if __name__ == '__main__':
    main()
