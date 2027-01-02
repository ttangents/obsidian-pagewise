const ARGS = { M: 2, L: 2, Q: 4, C: 6, Z: 0 };

function parse(d) {
	const t = d.match(/[MLQCZ]|-?(?:\d+\.?\d*|\.\d+)/g) || [], out = [];
	for (let i = 0; i < t.length;) {
		const type = t[i++];
		out.push([type, ...t.slice(i, i + ARGS[type]).map(Number)]);
		i += ARGS[type];
	}
	return out;
}

function flatten(path, k) {
	const contours = [];
	let cur = null, px = 0, py = 0;
	const push = (x, y) => { cur.push([x, y]); px = x; py = y; };
	const close = () => { if (cur && cur.length > 2) contours.push(cur); cur = null; };
	for (const [type, ...raw] of path) {
		const v = raw.map(n => n * k);
		if (type === 'M') { close(); cur = []; push(v[0], v[1]); }
		else if (type === 'L') push(v[0], v[1]);
		else if (type === 'Z') close();
		else {
			const pts = [[px, py]];
			for (let i = 0; i < v.length; i += 2) pts.push([v[i], v[i + 1]]);
			let length = 0;
			for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
			const n = Math.max(2, Math.min(type === 'Q' ? 24 : 32, Math.ceil(length / 7)));
			for (let s = 1; s <= n; s++) {
				const t = s / n;
				let q = pts;
				while (q.length > 1) q = q.slice(1).map((p, i) => [q[i][0] + (p[0] - q[i][0]) * t, q[i][1] + (p[1] - q[i][1]) * t]);
				push(q[0][0], q[0][1]);
			}
		}
	}
	close();
	for (const c of contours) {
		const a = c[0], b = c[c.length - 1];
		if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) c.pop();
	}
	return contours;
}

export function glyphs(font, text) {
	const k = 1000 / font.upm;
	return [...text].map(ch => {
		const g = font[ch];
		const contours = g ? flatten(parse(g[1]), k) : [];
		return { ch, contours, adv: (g ? g[0] : 0.6 * font.upm) * k, missing: contours.length === 0 };
	});
}
