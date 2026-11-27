import pool from '../config/db';

export interface CreateCloudImageDTO {
  file_key: string;
  file_url: string;
  catalog_id?: number | string | null;
  ground_id?: number | string | null;
  uploader_id?: number | string | null;
  file_size?: number | null;
  mime_type?: string | null;
}

/**
 * Data Access Layer (DAL) untuk Tabel cloud_images
 */
export const CloudImageModel = {
  create: async (data: CreateCloudImageDTO) => {
    const [result]: any = await pool.query(
      `INSERT INTO cloud_images (
        file_key, file_url, catalog_id, ground_id, uploader_id, file_size, mime_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.file_key,
        data.file_url,
        data.catalog_id ?? null,
        data.ground_id ?? null,
        data.uploader_id ?? null,
        data.file_size ?? null,
        data.mime_type ?? null
      ]
    );
    return result.insertId;
  },

  getByCatalogId: async (catalogId: number | string) => {
    const [rows]: any = await pool.query(
      'SELECT * FROM cloud_images WHERE catalog_id = ? ORDER BY id DESC',
      [catalogId]
    );
    return rows;
  },

  getByGroundId: async (groundId: number | string) => {
    const [rows]: any = await pool.query(
      'SELECT * FROM cloud_images WHERE ground_id = ? ORDER BY id DESC',
      [groundId]
    );
    return rows;
  },

  deleteByCatalogId: async (catalogId: number | string) => {
    const [result]: any = await pool.query(
      'DELETE FROM cloud_images WHERE catalog_id = ?',
      [catalogId]
    );
    return result.affectedRows > 0;
  },

  deleteByGroundId: async (groundId: number | string) => {
    const [result]: any = await pool.query(
      'DELETE FROM cloud_images WHERE ground_id = ?',
      [groundId]
    );
    return result.affectedRows > 0;
  },

  deleteByKey: async (fileKey: string) => {
    const [result]: any = await pool.query(
      'DELETE FROM cloud_images WHERE file_key = ?',
      [fileKey]
    );
    return result.affectedRows > 0;
  }
};

export default CloudImageModel;

