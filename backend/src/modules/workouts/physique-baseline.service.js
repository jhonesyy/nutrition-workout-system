const path = require('path');
const pool = require('../../config/db');
const {
  configureCloudinary
} = require('../../config/cloudinary');

const COOLDOWN_DAYS = 14;

const uploadToCloudinary = (file) => {
  const cloudinary = configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'nutrifit/physique-baselines',
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp']
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(file.buffer);
  });
};

const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;

  const cloudinary = configureCloudinary();

  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: 'image',
    invalidate: true
  });

  if (!['ok', 'not found'].includes(result.result)) {
    throw new Error('Cloudinary could not delete the uploaded image.');
  }
};

const getPhysiqueBaseline = async (userId) => {
  const result = await pool.query(
    `SELECT
        id,
        secure_url,
        created_at,
        file_bytes,
        file_format
     FROM workout.physique_baseline_photos
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );

  const history = result.rows.map((photo) => ({
    id: photo.id,
    secure_url: photo.secure_url,
    created_at: photo.created_at,
    file_bytes: photo.file_bytes,
    file_format: photo.file_format
  }));

  const latest = history[0] || null;

  let nextAvailableAt = null;

  if (latest) {
    nextAvailableAt = new Date(
      new Date(latest.created_at).getTime() +
      COOLDOWN_DAYS * 24 * 60 * 60 * 1000
    );
  }

  const canSubmit =
    !nextAvailableAt ||
    Date.now() >= nextAvailableAt.getTime();

  return {
    can_submit: canSubmit,
    cooldown_days: COOLDOWN_DAYS,
    next_available_at: nextAvailableAt
      ? nextAvailableAt.toISOString()
      : null,
    latest_submission: latest,
    history
  };
};

const submitPhysiqueBaseline = async (userId, file) => {
  if (!file) {
    throw new Error('Select a full-body progress photo.');
  }

  const client = await pool.connect();

  let transactionStarted = false;
  let uploaded = null;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    // Lock the member row so simultaneous submissions cannot bypass
    // the 14-day cooldown.
    const userResult = await client.query(
      `SELECT id
       FROM core.users
       WHERE id = $1
       FOR UPDATE`,
      [userId]
    );

    if (!userResult.rows[0]) {
      throw new Error('Member account not found.');
    }

    const latestResult = await client.query(
      `SELECT created_at
       FROM workout.physique_baseline_photos
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [userId]
    );

    if (latestResult.rows[0]) {
      const lastSubmittedAt = new Date(
        latestResult.rows[0].created_at
      );

      const nextAvailableAt = new Date(
        lastSubmittedAt.getTime() +
        COOLDOWN_DAYS * 24 * 60 * 60 * 1000
      );

      if (Date.now() < nextAvailableAt.getTime()) {
        const error = new Error(
          'You can submit another physique photo after the 14-day waiting period.'
        );

        error.statusCode = 429;
        error.nextAvailableAt = nextAvailableAt.toISOString();

        throw error;
      }
    }

    // Upload only after the server confirms the member is eligible.
    uploaded = await uploadToCloudinary(file);

    const originalFilename = path
      .basename(file.originalname || 'progress-photo')
      .slice(0, 255);

    const insertResult = await client.query(
      `INSERT INTO workout.physique_baseline_photos (
          user_id,
          secure_url,
          public_id,
          original_filename,
          file_bytes,
          file_format,
          created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
       RETURNING
          id,
          secure_url,
          created_at,
          file_bytes,
          file_format`,
      [
        userId,
        uploaded.secure_url,
        uploaded.public_id,
        originalFilename,
        uploaded.bytes || file.size,
        uploaded.format || null
      ]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return insertResult.rows[0];

  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error(
          'Physique baseline rollback failed:',
          rollbackError
        );
      }
    }

    if (uploaded && uploaded.public_id) {
      try {
        await deleteFromCloudinary(uploaded.public_id);
      } catch (cleanupError) {
        console.error(
          'Physique baseline Cloudinary cleanup failed:',
          cleanupError
        );
      }
    }

    throw error;

  } finally {
    client.release();
  }
};

module.exports = {
  getPhysiqueBaseline,
  submitPhysiqueBaseline
};