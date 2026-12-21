import { pgEnum } from 'drizzle-orm/pg-core';
import { SERVICE_TYPES } from '../../lib/project-stages';

// The three kinds of work the business does. Projects have one; leads are
// interested in any of them. (Its own file, so that the projects and the
// leads files can both use it without importing each other.)
export const serviceType = pgEnum('service_type', SERVICE_TYPES);
