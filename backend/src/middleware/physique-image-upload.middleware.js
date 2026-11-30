const multer = require('multer');

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const allowedMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp'
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return callback(
        new Error('Only JPEG, PNG, and WebP images are allowed.')
      );
    }

    callback(null, true);
  }
});

const hasValidImageSignature = (file) => {
  if (!file || !file.buffer) return false;

  const buffer = file.buffer;

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer.toString('ascii', 1, 4) === 'PNG' &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  const isWebp =
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';

  return isJpeg || isPng || isWebp;
};

const handlePhysiqueImageUpload = (req, res, next) => {
  upload.single('photo')(req, res, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            message: 'Image exceeds the 10 MB upload limit.'
          });
        }

        return res.status(400).json({
          message: error.message
        });
      }

      return res.status(400).json({
        message: error.message || 'Image upload validation failed.'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: 'Select a full-body progress photo.'
      });
    }

    if (!hasValidImageSignature(req.file)) {
      return res.status(400).json({
        message: 'The uploaded file is not a valid JPEG, PNG, or WebP image.'
      });
    }

    next();
  });
};

module.exports = {
  handlePhysiqueImageUpload
};
