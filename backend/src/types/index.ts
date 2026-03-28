export interface IUser {
  id: string;
  name: string;
  email: string;
  password?: string; 
  language_preference?: 'en' | 'rw';
  role?: 'user' | 'admin'; 
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ICrop {
  id: string;
  user_id: string;
  crop_name: string;
  variety?: string;
  planting_date: Date;
  expected_harvest?: Date;
  location?: string;
  notes?: string;
  status: 'planted' | 'growing' | 'harvested' | 'failed';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PaginationQuery {
  page?: string;
  limit?: string;
  sort?: string;
  order?: 'ASC' | 'DESC';
}

export interface CropQuery extends PaginationQuery {
  status?: 'planted' | 'growing' | 'harvested' | 'failed';
}

export interface IHarvest {
  id: string;
  crop_id: string;
  user_id: string;
  quantity?: number;
  harvest_date?: Date;
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}