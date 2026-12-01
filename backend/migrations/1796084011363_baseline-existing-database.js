exports.up = (pgm) => {
  // Existing NutriFit database baseline.
  // Existing tables and data are already present across multiple schemas.
  // Intentionally do not create, alter, or drop existing database objects.
};

exports.down = (pgm) => {
  // Intentionally empty.
  // Rolling back this baseline must never delete existing application data.
};
