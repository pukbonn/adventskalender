// This file is created by generate_images.js.
import generated from '../photos.generated.json'

function toUrl(path) {
	return path ? `${process.env.PUBLIC_URL}/${path}` : null
}

export function getPhotoPaths({ date, photos }) {
	return (photos || [])
		.map(filename => toUrl(generated.photo[`${date}/${filename}`]))
		.filter(Boolean) // missing or broken photos
}

export function getThumbnailPath({ date, thumbnail, photos }) {
	const filename = thumbnail || (photos || []).filter(Boolean)[0]
	return toUrl(generated.thumbnail[`${date}/${filename}`])
}
