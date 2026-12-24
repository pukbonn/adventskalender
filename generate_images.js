// Creates the web versions of all photos that are used in src/data.yaml.
//
// The originals in src/photos stay untouched and are never published.
// They can have any size and can be JPG, PNG, WebP or HEIC/HEIF (iPhone).
//
// Runs automatically before `yarn start` and `yarn build`.
// Already converted photos are skipped.

const { createHash } = require('crypto')
const { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } = require('fs')
const { availableParallelism } = require('os')
const path = require('path')
const { crc32, deflateSync } = require('zlib')
const YAML = require('js-yaml')
const decodeHeic = require('heic-decode')
const sharp = require('sharp')

// Longest side in pixels. Smaller originals are not enlarged.
const VARIANTS = {
  photo: { size: 1600, quality: 80 },
  thumbnail: { size: 400, quality: 75 },
}

const data_path = path.join(__dirname, 'src/data.yaml')
const originals_dir = path.join(__dirname, 'src/photos')
const output_dir = path.join(__dirname, 'public/photos')
const manifest_path = path.join(__dirname, 'src/photos.generated.json')

function warn(message) {
  // The "::warning::" prefix shows the message in the summary of the GitHub Action.
  console.warn(process.env.GITHUB_ACTIONS ? `::warning file=src/data.yaml::${message}` : `⚠️  ${message}`)
}

function loadJobs() {
  const { days } = YAML.load(readFileSync(data_path, 'utf8'))
  const jobs = new Map()

  for (const day of days) {
    const date = day.date.toISOString().split('T')[0]
    const photos = (day.photos || []).filter(Boolean)
    const thumbnail = day.thumbnail || photos[0] // same fallback as in src/lib/photoPaths.js

    for (const filename of photos) {
      jobs.set(`photo ${date}/${filename}`, { variant: 'photo', date, filename })
    }
    if (thumbnail) {
      jobs.set(`thumbnail ${date}/${thumbnail}`, { variant: 'thumbnail', date, filename: thumbnail })
    }
  }

  return [...jobs.values()]
}

function isHeic(buffer) {
  // Check the content, as iPhone photos sometimes end up with the wrong file extension.
  return buffer.toString('latin1', 4, 8) === 'ftyp'
    && ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(buffer.toString('latin1', 8, 12))
}

function findHeicColorProfile(buffer) {
  // The profile is in a box that looks like this: [size: 4 bytes]["colr"]["prof"][ICC profile]
  for (let index = buffer.indexOf('colrprof'); index !== -1; index = buffer.indexOf('colrprof', index + 1)) {
    const profile = buffer.subarray(index + 8, index - 4 + buffer.readUInt32BE(index - 4))
    if (profile.toString('latin1', 16, 20) === 'RGB ') {
      return profile
    }
  }
  return null
}

async function heicToPng(buffer) {
  // sharp can not read HEIC, so it gets decoded to an uncompressed PNG first.
  const { width, height, data } = await decodeHeic({ buffer })
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .removeAlpha()
    .png({ compressionLevel: 0 })
    .toBuffer()

  // The decoder drops the color profile. Without it, iPhone photos would look pale.
  const profile = findHeicColorProfile(buffer)
  if (!profile) {
    return png
  }

  const content = Buffer.concat([Buffer.from('iCCPicc\0\0', 'latin1'), deflateSync(profile)])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(content.length - 4)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(content))

  const header_end = 33 // PNG signature + IHDR chunk
  return Buffer.concat([png.subarray(0, header_end), length, content, checksum, png.subarray(header_end)])
}

async function convert({ variant, date, filename }) {
  const original = readFileSync(path.join(originals_dir, date, filename))
  const { size, quality } = VARIANTS[variant]

  // The hash changes with the content, so browsers never show an outdated photo.
  const hash = createHash('sha256').update(original).update(JSON.stringify([size, quality])).digest('hex').slice(0, 12)
  const name = path.parse(filename).name.replace(/[^\w-]+/g, '_')
  const output_name = `${date}/${name}-${variant}-${hash}.webp`
  const output_path = path.join(output_dir, output_name)

  if (!existsSync(output_path)) {
    mkdirSync(path.dirname(output_path), { recursive: true })
    const temporary_path = `${output_path}.tmp`
    await sharp(isHeic(original) ? await heicToPng(original) : original)
      .autoOrient()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toFile(temporary_path)
    renameSync(temporary_path, output_path) // an interrupted run leaves no broken photo behind
  }

  return output_name
}

function removeUnusedFiles(used_names) {
  if (!existsSync(output_dir)) {
    return
  }
  for (const entry of readdirSync(output_dir, { recursive: true, withFileTypes: true })) {
    const file_path = path.join(entry.parentPath, entry.name)
    const name = path.relative(output_dir, file_path).split(path.sep).join('/')
    if (entry.isFile() && !used_names.has(name)) {
      rmSync(file_path)
    }
  }
}

async function generateImages() {
  const jobs = loadJobs()
  const manifest = { photo: {}, thumbnail: {} }
  const queue = [...jobs]

  async function work() {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { variant, date, filename } = job
      const key = `${date}/${filename}`
      try {
        manifest[variant][key] = `photos/${await convert(job)}`
      } catch (error) {
        // One broken photo should not prevent the whole website from being published.
        const reason = error.code === 'ENOENT' ? 'Datei nicht gefunden' : error.message
        warn(`Foto wird nicht angezeigt: src/photos/${key} (${reason})`)
      }
    }
  }
  await Promise.all(Array.from({ length: availableParallelism() }, work))

  const names = Object.values(manifest).flatMap(files => Object.values(files))
  removeUnusedFiles(new Set(names.map(name => name.replace('photos/', ''))))

  // Sorted and only written on changes, so the dev server does not reload for nothing.
  for (const variant of Object.keys(manifest)) {
    manifest[variant] = Object.fromEntries(Object.entries(manifest[variant]).sort(([a], [b]) => a < b ? -1 : 1))
  }
  const manifest_json = JSON.stringify(manifest, null, 2)
  if (!existsSync(manifest_path) || readFileSync(manifest_path, 'utf8') !== manifest_json) {
    writeFileSync(manifest_path, manifest_json)
  }

  console.log(`Fotos: ${names.length} von ${jobs.length} Web-Versionen sind bereit.`)
}

module.exports = generateImages

if (require.main === module) {
  generateImages().catch(error => {
    console.error(error)
    process.exit(1)
  })
}
