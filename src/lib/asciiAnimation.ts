export type AsciiAnimationOptions = {
	columns?: number;
	fontSize?: number;
	cellWidth?: number;
	lineHeight?: number;
	framesPerSecond?: number;
	shimmer?: number;
	characters?: string;
	color?: string;
	opacity?: number;
};

const defaults = {
	columns: 80,
	fontSize: 10,
	cellWidth: 6,
	lineHeight: 10,
	framesPerSecond: 16,
	shimmer: 1,
	characters: '.:-=+*#%@',
	color: '#000000',
	opacity: 1
} satisfies Required<AsciiAnimationOptions>;

/** Draws a loaded image as subtly animated ASCII. Returns a cleanup function. */
export function animateAsciiImage(
	svg: SVGSVGElement,
	image: HTMLImageElement,
	options: AsciiAnimationOptions = {}
): () => void {
	if (!image.complete || !image.naturalWidth) {
		throw new Error('The source image must be loaded before starting the ASCII animation.');
	}

	const settings = { ...defaults, ...options };
	if (
		settings.columns <= 0 ||
		settings.cellWidth <= 0 ||
		settings.lineHeight <= 0 ||
		settings.framesPerSecond <= 0 ||
		!settings.characters.length
	) {
		throw new Error('ASCII animation dimensions, frame rate, and characters must be nonempty.');
	}
	const columns = Math.max(1, Math.round(settings.columns));
	const rows = Math.max(
		1,
		Math.round(
			(columns * image.naturalHeight * settings.cellWidth) /
				(image.naturalWidth * settings.lineHeight)
		)
	);
	const sample = document.createElement('canvas');
	sample.width = columns;
	sample.height = rows;
	const sampleContext = sample.getContext('2d', { willReadFrequently: true });
	if (!sampleContext) throw new Error('Canvas 2D is unavailable.');

	sampleContext.drawImage(image, 0, 0, columns, rows);
	const pixels = sampleContext.getImageData(0, 0, columns, rows).data;
	const width = columns * settings.cellWidth;
	const height = rows * settings.lineHeight;
	svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
	svg.setAttribute('preserveAspectRatio', 'none');
	svg.setAttribute('fill', settings.color);
	svg.setAttribute('font-family', 'monospace');
	svg.setAttribute('font-size', String(settings.fontSize));
	svg.setAttribute('dominant-baseline', 'text-before-edge');
	const cells: { element: SVGTextElement; x: number; y: number; base: number }[] = [];
	const fragment = document.createDocumentFragment();
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			const pixel = (y * columns + x) * 4;
			const alpha = pixels[pixel + 3] / 255;
			if (alpha < 0.12) continue;
			const brightness =
				(0.2126 * pixels[pixel] + 0.7152 * pixels[pixel + 1] + 0.0722 * pixels[pixel + 2]) / 255;
			const element = document.createElementNS('http://www.w3.org/2000/svg', 'text');
			element.setAttribute('x', String(x * settings.cellWidth));
			element.setAttribute('y', String(y * settings.lineHeight));
			element.setAttribute('opacity', String(alpha * settings.opacity));
			fragment.appendChild(element);
			cells.push({
				element,
				x,
				y,
				base: Math.round((1 - brightness) * (settings.characters.length - 1))
			});
		}
	}
	svg.replaceChildren(fragment);

	const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
	const characters = settings.characters;
	let frameId = 0;
	let lastDraw = -Infinity;

	function draw(time: number) {
		for (const { element, x, y, base } of cells) {
			const wave = motionPreference.matches
				? 0
				: settings.shimmer *
					(Math.sin(x * 0.19 + y * 0.13 + time * 0.0015) +
						0.5 * Math.sin(x * 0.43 - y * 0.17 + time * 0.001));
			const characterIndex = Math.max(0, Math.min(characters.length - 1, base + Math.round(wave)));

			element.textContent = characters[characterIndex];
		}
	}

	function tick(time: number) {
		if (time - lastDraw >= 1000 / settings.framesPerSecond) {
			draw(time);
			lastDraw = time;
		}
		frameId = requestAnimationFrame(tick);
	}

	function updateMotion() {
		cancelAnimationFrame(frameId);
		lastDraw = -Infinity;
		draw(0);
		if (!motionPreference.matches) frameId = requestAnimationFrame(tick);
	}

	motionPreference.addEventListener('change', updateMotion);
	updateMotion();

	return () => {
		cancelAnimationFrame(frameId);
		motionPreference.removeEventListener('change', updateMotion);
	};
}
