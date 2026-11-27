import pool from '../config/db';

/**
 * Data Access Layer (DAL) untuk Tabel reviews
 */
export const ReviewModel = {
  findPublished: async (limit: number = 10) => {
    const [rows]: any = await pool.query(
      'SELECT id, visitor_name, rating, comment, visit_date, created_at FROM reviews WHERE is_published = TRUE ORDER BY id DESC LIMIT ?',
      [limit]
    );
    return rows;
  },

  findById: async (id: number | string) => {
    const [rows]: any = await pool.query('SELECT * FROM reviews WHERE id = ?', [id]);
    return rows[0] || null;
  },

  create: async (data: any) => {
    const [result]: any = await pool.query(
      'INSERT INTO reviews (visitor_name, rating, comment, visit_date, is_published) VALUES (?, ?, ?, ?, TRUE)',
      [data.visitor_name, data.rating, data.comment, data.visit_date || 'Hari ini']
    );
    return ReviewModel.findById(result.insertId);
  },

  delete: async (id: number | string) => {
    const [result]: any = await pool.query('DELETE FROM reviews WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },

  /**
   * Distribusi rating ulasan bintang 1 s/d 5 dan rata-rata rating untuk analitik Dashboard Web
   */
  getRatingDistribution: async () => {
    const [groupRows]: any = await pool.query(
      `SELECT rating, COUNT(*) AS count
       FROM reviews
       WHERE is_published = TRUE
       GROUP BY rating
       ORDER BY rating ASC`
    );

    const [avgRows]: any = await pool.query(
      `SELECT
        COUNT(*) AS total_reviews,
        COALESCE(ROUND(AVG(rating), 2), 0) AS average_rating
       FROM reviews
       WHERE is_published = TRUE`
    );

    const countsByRating = new Map<number, number>();
    for (const row of groupRows || []) {
      countsByRating.set(Number(row.rating), Number(row.count || 0));
    }

    const distribution = [1, 2, 3, 4, 5].map((star) => ({
      rating: star,
      count: countsByRating.get(star) || 0
    }));

    const summary = avgRows[0] || {};
    return {
      average_rating: Number(summary.average_rating || 0),
      total_reviews: Number(summary.total_reviews || 0),
      distribution
    };
  }
};

export default ReviewModel;

