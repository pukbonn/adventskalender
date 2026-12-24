// The dev server (`yarn start`) loads this file automatically. It is not part of the website.
// Used here to convert photos again, when a photo or data.yaml changes while the dev server is running.

const { watch } = require('fs')
const path = require('path')
const generateImages = require('../generate_images')

module.exports = function () {
	let timeout = null
	let running = Promise.resolve()

	function onChange() {
		clearTimeout(timeout)
		timeout = setTimeout(() => {
			running = running.then(generateImages).catch(error => console.error(error))
		}, 500)
	}

	watch(path.join(__dirname, 'photos'), { recursive: true }, onChange)
	watch(__dirname, (_, filename) => {
		if (filename === 'data.yaml') {
			onChange()
		}
	})
}
