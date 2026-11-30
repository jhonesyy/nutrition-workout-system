const physiqueBaselineService = require('./physique-baseline.service');

const getMyPhysiqueBaseline = async (req, res) => {
  try {
    const userId = Number(req.user.userId);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        message: 'Invalid member session.'
      });
    }

    const result = await physiqueBaselineService.getPhysiqueBaseline(
      userId
    );

    return res.json(result);

  } catch (error) {
    console.error('Physique baseline history error:', error);

    return res.status(500).json({
      message: 'Unable to load physique baseline history.'
    });
  }
};

const uploadMyPhysiqueBaseline = async (req, res) => {
  try {
    const userId = Number(req.user.userId);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        message: 'Invalid member session.'
      });
    }

    if (req.body.confirm_full_body !== 'true') {
      return res.status(400).json({
        message: 'Please confirm that your photo shows your full body.'
      });
    }

    const photo = await physiqueBaselineService.submitPhysiqueBaseline(
      userId,
      req.file
    );

    return res.status(201).json({
      message: 'Physique baseline photo submitted successfully.',
      photo
    });

  } catch (error) {
    console.error('Physique baseline upload error:', error);

    return res.status(error.statusCode || 400).json({
      message: error.message || 'Physique baseline upload failed.',
      next_available_at: error.nextAvailableAt || null
    });
  }
};

module.exports = {
  getMyPhysiqueBaseline,
  uploadMyPhysiqueBaseline
};