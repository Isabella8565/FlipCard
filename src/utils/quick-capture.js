// Quick capture: turn one typed, pasted or dictated sentence about a person into the
// fields of the Add a Person form, like an online shop recognising a pasted address.
//
//   "Just listened to Alex's talk at SLAS 2025, he is CTO at BioLab, talked about AI for
//    Science, I want to talk with him about cooperation"
//   -> name Alex, company BioLab, job title CTO, where met SLAS 2025,
//      talked about AI for Science, why contact cooperation
//
// Plain English sentence patterns, nothing leaves the browser. Anything that can't be
// found stays empty; the user reviews and edits everything before saving.

const ROLE_WORDS = /\b(ceo|cto|cfo|coo|cmo|cio|cso|vp|svp|evp|president|founder|co-?founder|owner|partner|principal|director|manager|head|lead|chief|chair(?:man|woman|person)?|officer|engineer|developer|designer|architect|scientist|researcher|professor|lecturer|teacher|dean|student|phd|postdoc|analyst|consultant|specialist|advisor|adviser|investor|associate|assistant|coordinator|executive|representative|rep|recruiter|doctor|physician|nurse|lawyer|attorney|editor|journalist|producer|chef|buyer|seller|salesperson|sales)\b/i;

// Words that start sentences or refer to people but are not names
const NOT_A_NAME = new Set(['i', 'he', 'she', 'they', 'we', 'you', 'it', 'his', 'her', 'their', 'my', 'our',
    'just', 'today', 'yesterday', 'tonight', 'this', 'that', 'the', 'a', 'an', 'met', 'listened', 'heard',
    'talked', 'spoke', 'chatted', 'want', 'need', 'hope', 'also', 'and', 'but', 'so', 'then', 'after', 'at']);

const NAME = String.raw`((?:(?:Dr|Prof|Mr|Ms|Mrs|Mx)\.?\s+)?[A-Z][A-Za-z\u00C0-\u024F'’-]+(?:\s+[A-Z][A-Za-z\u00C0-\u024F'’-]+){0,2})`;
// Ways a sentence says you met or talked to someone (first letter either case)
const MET = String.raw`(?:[Mm]et|[Mm]eet|[Ll]istened to|[Hh]eard|[Tt]alked (?:to|with)|[Ss]poke (?:to|with)|[Cc]hat(?:ted)? with|[Rr]an into|(?:[Ww]as|[Gg]ot) introduced to|[Ss]aw|[Hh]ad (?:a |an )?(?:[\w-]+ )?(?:chat|talk|call|coffee|conversation|meeting|lunch|dinner) with)`;
const STOP = String.raw`(?=\s*(?:[,.;!?\n]|$|\s(?:and|but|who|where|which|because|so|he|she|they|i|we)\b))`;

function tidy(s) {
    return String(s || '')
        .replace(/\s+/g, ' ')
        .replace(/^(?:the|a|an)\s+(?=[A-Z])/, '')
        .replace(/[\s,.;:!?'"’)]+$/, '')
        .replace(/^['"‘“(]+/, '')
        .trim();
}

function cleanName(s) {
    let n = tidy(s).replace(/['’]s$/i, '');
    const first = n.replace(/^(?:Dr|Prof|Mr|Ms|Mrs|Mx)\.?\s+/i, '').split(/\s+/)[0] || '';
    if (!first || NOT_A_NAME.has(first.toLowerCase()) || ROLE_WORDS.test(n) && n.split(/\s+/).length === 1) return '';
    return n;
}

const firstMatch = (text, patterns, pick = m => m[1]) => {
    for (const re of patterns) {
        const m = text.match(re);
        if (m) {
            const v = pick(m);
            if (v && tidy(v)) return v;
        }
    }
    return '';
};

export function parseQuickCapture(input) {
    const text = String(input || '').replace(/\s+/g, ' ').trim();
    const out = { name: '', company: '', role: '', whereMet: '', talkedAbout: '', whyContact: '', phones: [], emails: [], linkedInUrl: '' };
    if (!text) return out;

    // Contact details, if the sentence happens to include any
    out.emails = [...new Set(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])];
    const li = text.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i);
    if (li) out.linkedInUrl = li[0].replace(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?/i, 'https://');
    out.phones = (text.replace(/[A-Za-z0-9._%+-]+@\S+/g, ' ').match(/\+?\(?\d[\d\s().-]{6,}\d/g) || [])
        .map(p => p.trim())
        .filter(p => { const d = p.replace(/\D/g, ''); return d.length >= 7 && d.length <= 15 && !/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(p); });

    // Name: "Alex's talk", "met Alex", "talked with Alex", "his name is Alex", "Alex is ..."
    out.name = cleanName(firstMatch(text, [
        new RegExp(String.raw`\b(?:name is|named|called)\s+` + NAME),
        new RegExp(NAME + String.raw`['’]s\s+(?:talk|keynote|presentation|session|lecture|panel|booth|demo|poster|workshop|webinar|class|seminar|pitch|team|company|startup|lab)\b`),
        new RegExp(String.raw`\b` + MET + String.raw`\s+` + NAME),
        new RegExp(String.raw`^` + NAME + String.raw`\s+(?:is|was|from|at|,)`)
    ]));

    // Job title and company: "he is CTO at BioLab", "she's head of partnerships at BioLab",
    // "Alex is a professor of physics at MIT", "Alex, CTO of BioLab"
    // (a name only counts before a real "is" or "was", so "Alex's talk" is not "Alex is talk")
    const WHO = String.raw`(?:\b(?:[Hh]e|[Ss]he|[Tt]hey|[Ww]ho)\s*(?:is|was|['’]s|are)|` + NAME + String.raw`\s+(?:is|was))\s+(?:(?:a|an|the)\s+)?`;
    const tries = [
        new RegExp(WHO + String.raw`([^,.;]+?)\s+(?:at|from|with|for)\s+([^,.;]+)`, 'g'),
        new RegExp(WHO + String.raw`([^,.;]+?)\s+of\s+([^,.;]+)`, 'g'),
        /,\s*(?:(?:a|an|the)\s+)?([A-Za-z][^,.;]*?)\s+(?:at|of)\s+([A-Z][^,.;]*)/g
    ];
    found: for (const re of tries) {
        for (const m of text.matchAll(re)) {
            const [role, company] = m.slice(-2);
            if (ROLE_WORDS.test(role)) {
                out.role = tidy(role);
                out.company = tidy(company.split(/\s+(?:and|who|where|which|because|so|he|she|they|i|we)\s+/i)[0]);
                break found;
            }
        }
    }
    if (!out.role) {
        out.role = tidy(firstMatch(text, [
            /\b(?:he|she|they)\s*(?:is|was|['’]s)\s+(?:(?:a|an|the)\s+)?([^,.;]+)/i,
            /\bas\s+(?:(?:a|an|the)\s+)?([^,.;]+)/i
        ], m => ROLE_WORDS.test(m[1]) ? m[1] : ''));
    }
    if (!out.company) {
        out.company = tidy(firstMatch(text, [
            new RegExp(String.raw`\b(?:works?|working)\s+(?:at|for)\s+([^,.;]+?)` + STOP, 'i'),
            /\bfrom\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})/
        ]));
    }

    // Where you met: "talk at SLAS 2025", "met him at the BioLab booth", "during the MIT summit"
    out.whereMet = tidy(firstMatch(text, [
        new RegExp(String.raw`\b(?:talk|keynote|presentation|session|lecture|panel|booth|poster|demo|meetup|meeting|dinner|lunch|breakfast|coffee|event|conference|workshop|seminar|webinar|summit|expo|fair|party|class)\s+(?:at|in|during)\s+([^,.;]+?)` + STOP, 'i'),
        new RegExp(String.raw`\b` + MET + String.raw`\s+(?:(?:him|her|them)\s+|` + NAME + String.raw`\s+)?(?:at|in|during)\s+([^,.;]+?)` + STOP),
        new RegExp(String.raw`\b(?:at|during)\s+((?:the\s+)?[A-Z][\w&'-]*(?:\s+[\w&'-]+){0,4}\s+(?:conference|summit|expo|fair|meetup|workshop|forum|congress|symposium|show|week|festival)|[A-Z]{2,}[\w-]*\s+\d{2,4})\b`)
    ], m => m[m.length - 1]));

    // What you talked about: "talked about AI for Science", "his talk was on ...", "discussed ..."
    out.talkedAbout = tidy(firstMatch(text, [
        new RegExp(String.raw`\b(?:talked|spoke|chatted|presented|was|were|talking)\s+(?:about|on)\s+([^,.;]+?)` + STOP, 'i'),
        new RegExp(String.raw`\b(?:talk|keynote|presentation|lecture|session|panel|speech)\s+(?:was\s+)?(?:about|on)\s+([^,.;]+?)` + STOP, 'i'),
        new RegExp(String.raw`\bdiscussed\s+([^,.;]+?)` + STOP, 'i')
    ]));

    // Why you want to contact them: "I want to talk with him about cooperation",
    // "would like to learn more about his lab", "interested in a partnership"
    const want = text.match(/\b(?:(?:i|we)\s*)?(?:want|would like|['’]d like|hope|plan|need|wish)\s+to\s+([^.;!?]+)/i);
    if (want) {
        const topic = want[1].match(/\b(?:talk|speak|chat|meet|follow up|connect|catch up)\s+(?:(?:with|to)\s+)?(?:him|her|them|[A-Z][\w'-]*)?\s*(?:about|on|regarding)\s+(.+)/i);
        out.whyContact = tidy(topic ? topic[1] : want[1]);
    } else {
        out.whyContact = tidy(firstMatch(text, [/\binterested in\s+([^,.;]+)/i, /\bto discuss\s+([^,.;]+)/i]));
    }
    return out;
}
