package com.saverly.app.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [SavedMessageEntity::class, ActivityLogEntity::class],
    version = 1,
    exportSchema = false
)
abstract class SaverlyDatabase : RoomDatabase() {
    abstract fun savedMessageDao(): SavedMessageDao
    abstract fun activityLogDao(): ActivityLogDao

    companion object {
        @Volatile
        private var INSTANCE: SaverlyDatabase? = null

        fun getInstance(context: Context): SaverlyDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    SaverlyDatabase::class.java,
                    "saverly_native.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
