import pool from '../config/db';

/**
 * Data Access Layer (DAL) untuk Tabel grounds
 */
export const GroundModel = {
  findAll: async () => {
    const [rows]: any = await pool.query(
      `SELECT
        g.*,
        COALESCE(ci.file_url, g.image_url) AS image_url
       FROM grounds g
       LEFT JOIN (
         SELECT sub1.ground_id, sub1.file_url
         FROM cloud_images sub1
         INNER JOIN (
           SELECT ground_id, MAX(id) AS max_id
           FROM cloud_images
           WHERE ground_id IS NOT NULL
           GROUP BY ground_id
         ) sub2 ON sub1.id = sub2.max_id
       ) ci ON ci.ground_id = g.id
       ORDER BY g.code ASC`
    );
    return rows;
  },

  findById: async (id: number | string) => {
    const [rows]: any = await pool.query(
      `SELECT
        g.*,
        COALESCE(ci.file_url, g.image_url) AS image_url
       FROM grounds g
       LEFT JOIN (
         SELECT sub1.ground_id, sub1.file_url
         FROM cloud_images sub1
         INNER JOIN (
           SELECT ground_id, MAX(id) AS max_id
           FROM cloud_images
           WHERE ground_id IS NOT NULL
           GROUP BY ground_id
         ) sub2 ON sub1.id = sub2.max_id
       ) ci ON ci.ground_id = g.id
       WHERE g.id = ?`,
      [id]
    );
    return rows[0] || null;
  },

  findByCodeOrId: async (identifier: string | number) => {
    const isNum = !isNaN(Number(identifier));
    const numId = isNum ? parseInt(String(identifier), 10) : -1;
    const [rows]: any = await pool.query(
      `SELECT
        g.*,
        COALESCE(ci.file_url, g.image_url) AS image_url
       FROM grounds g
       LEFT JOIN (
         SELECT sub1.ground_id, sub1.file_url
         FROM cloud_images sub1
         INNER JOIN (
           SELECT ground_id, MAX(id) AS max_id
           FROM cloud_images
           WHERE ground_id IS NOT NULL
           GROUP BY ground_id
         ) sub2 ON sub1.id = sub2.max_id
       ) ci ON ci.ground_id = g.id
       WHERE UPPER(g.code) = UPPER(?) OR g.id = ?
       LIMIT 1`,
      [identifier, numId]
    );
    return rows[0] || null;
  },

  findByCode: async (code: string) => {
    const [rows]: any = await pool.query(
      'SELECT id FROM grounds WHERE UPPER(code) = UPPER(?)',
      [String(code).trim()]
    );
    return rows[0] || null;
  },

  findConflictCode: async (code: string, excludeId: number | string) => {
    const [rows]: any = await pool.query(
      'SELECT id FROM grounds WHERE code = ? AND id != ?',
      [String(code).trim().toUpperCase(), excludeId]
    );
    return rows[0] || null;
  },

  create: async (data: any) => {
    const [result]: any = await pool.query(
      `INSERT INTO grounds (
        code, name, capacity_badge, description, area_size, terrain_feature,
        nearby_facility, toilet_distance, highlight_text, highlight_theme, image_url, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.code,
        data.name,
        data.capacity_badge,
        data.description || '',
        data.area_size || '',
        data.terrain_feature || '',
        data.nearby_facility || '',
        data.toilet_distance || '',
        data.highlight_text || '',
        data.highlight_theme || 'green',
        data.image_url || null,
        data.is_active !== undefined ? data.is_active : 1
      ]
    );

    return GroundModel.findById(result.insertId);
  },

  update: async (id: number | string, data: any) => {
    await pool.query(
      `UPDATE grounds SET
        code = ?, name = ?, capacity_badge = ?, description = ?, area_size = ?,
        terrain_feature = ?, nearby_facility = ?, toilet_distance = ?,
        highlight_text = ?, highlight_theme = ?, image_url = ?, is_active = ?
      WHERE id = ?`,
      [
        data.code,
        data.name,
        data.capacity_badge,
        data.description,
        data.area_size,
        data.terrain_feature,
        data.nearby_facility,
        data.toilet_distance,
        data.highlight_text,
        data.highlight_theme,
        data.image_url,
        data.is_active,
        id
      ]
    );

    return GroundModel.findById(id);
  },

  delete: async (id: number | string) => {
    const [result]: any = await pool.query('DELETE FROM grounds WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },

  countActive: async () => {
    const [rows]: any = await pool.query('SELECT COUNT(*) as count FROM grounds WHERE is_active = TRUE');
    return rows[0].count;
  },

  countAll: async () => {
    const [rows]: any = await pool.query('SELECT COUNT(*) as count FROM grounds');
    return rows[0].count;
  }
};

export default GroundModel;