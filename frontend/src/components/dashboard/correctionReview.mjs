const actionRef = /^\s*(?:-\s+)?uses:\s*['"]?([\w.-]+\/[\w.-]+)@([^\s'"#]+)['"]?\s*(?:#.*)?$/;
const sha = /^[a-f0-9]{40}$/i;
export function analyzeCorrection(original, modified) {
    const a = original.replace(/\r\n/g, "\n").split("\n");
    const b = modified.replace(/\r\n/g, "\n").split("\n");
    if (
        (a.length + 1) * (b.length + 1) > 1000000 ||
        a.length + b.length > 3000
    ) return null;
    const width = b.length + 1;
    const table = new Uint16Array(
        (a.length + 1) * width
    );
    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) {
            table[i * width + j] =
                a[i] === b[j]
                ? 1 + table[(i + 1) * width + j + 1]
                : Math.max(
                    table[(i + 1) * width + j],
                    table[i * width + j + 1]
                );
        }
    }
    let i = 0, j = 0;
    const rows = [];
    while (i < a.length || j < b.length) {
        if (
            i < a.length &&
            j < b.length &&
            a[i] === b[j]
        ) {
            rows.push({
                type: "same",
                old: i + 1,
                next: j + 1,
                text: a[i]
            });
            i++;
            j++;
        } else if (
            i < a.length &&
            (
                j === b.length ||
                table[(i + 1) * width + j] >=
                table[i * width + j + 1]
            )
        ) {
            rows.push({
                type: "removed",
                old: i + 1,
                text: a[i++]
            });
        } else {
            rows.push({
                type: "added",
                next: j + 1,
                text: b[j++]
            });
        }
    }
    const removed = rows.filter(
        r => r.type === "removed"
    );
    const added = rows.filter(
        r => r.type === "added"
    );
    const pins = [];
    for (const row of removed) {
        const oldRef = row.text.match(actionRef);
        if (!oldRef || sha.test(oldRef[2])) continue;
        const matches = added.filter(r => {
            const ref = r.text.match(actionRef);
            return ref &&
                ref[1] === oldRef[1] &&
                sha.test(ref[2]);
        });
        const oldCount = removed.filter(
            r => r.text.match(actionRef)?.[1] === oldRef[1]
        ).length;
        if (matches.length === 1 && oldCount === 1) {
            const candidate = matches[0];
            pins.push({
                action: oldRef[1],
                before: oldRef[2],
                after: candidate.text.match(actionRef)[2],
                oldLine: row.old,
                newLine: candidate.next
            });
        }
    }
    const context = new Set();
    rows.forEach((row, index) => {
        if (row.type !== "same") {
            for (
                let k = Math.max(0, index - 2);
                k <= Math.min(rows.length - 1, index + 2);
                k++
            ) {
                context.add(k);
            }
        }
    });
    const compact = [];
    let previous = -1;
    for (const index of [...context].sort((x,y) => x-y)) {
        if (index > previous + 1) {
            compact.push({ type: "gap" });
        }
        compact.push(rows[index]);
        previous = index;
    }
    if (previous >= 0 && previous < rows.length - 1) {
        compact.push({ type: "gap" });
    }
    return {
        rows: compact,
        added: added.length,
        removed: removed.length,
        pins,
        pinOnly:
            pins.length > 0 &&
            pins.length === added.length &&
            pins.length === removed.length &&
            pins.every(pin => {
                return a[pin.oldLine - 1].replace(
                    pin.action + "@" + pin.before,
                    pin.action + "@" + pin.after
                ) === b[pin.newLine - 1];
            })
    };
}
