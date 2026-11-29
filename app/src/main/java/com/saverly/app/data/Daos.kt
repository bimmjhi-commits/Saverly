package com.saverly.app.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface SavedMessageDao {
    @Query("SELECT * FROM saved_messages ORDER BY isPinned DESC, timestamp DESC")
    fun observeAllMessages(): Flow<List<SavedMessageEntity>>

    @Query("SELECT COUNT(*) FROM saved_messages")
    fun observeSavedCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM saved_messages WHERE isDeleted = 1")
    fun observeDeletedCount(): Flow<Int>

    @Query(
        "SELECT * FROM saved_messages " +
            "WHERE sender = :sender AND conversationTitle = :conversationTitle AND isDeleted = 0 " +
            "ORDER BY timestamp DESC LIMIT 1"
    )
    suspend fun findLatestNonDeleted(
        sender: String,
        conversationTitle: String
    ): SavedMessageEntity?

    @Query(
        "SELECT * FROM saved_messages " +
            "WHERE sender = :sender AND text = :text AND timestamp >= :sinceTs " +
            "ORDER BY timestamp DESC LIMIT 1"
    )
    suspend fun findDuplicateRecent(
        sender: String,
        text: String,
        sinceTs: Long
    ): SavedMessageEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(entity: SavedMessageEntity): Long

    @Query("UPDATE saved_messages SET isDeleted = 1 WHERE id = :id")
    suspend fun markAsDeleted(id: Long)

    @Query("UPDATE saved_messages SET isPinned = :pinned WHERE id = :id")
    suspend fun updatePinned(id: Long, pinned: Boolean)

    @Query("DELETE FROM saved_messages WHERE id = :id")
    suspend fun deleteById(id: Long)

    @Query("DELETE FROM saved_messages WHERE timestamp < :cutoffTs")
    suspend fun deleteOlderThan(cutoffTs: Long)

    @Query("DELETE FROM saved_messages")
    suspend fun deleteAll()
}

@Dao
interface ActivityLogDao {
    @Query("SELECT * FROM activity_logs ORDER BY timestamp DESC")
    fun observeAllLogs(): Flow<List<ActivityLogEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(log: ActivityLogEntity): Long

    @Query("DELETE FROM activity_logs WHERE timestamp < :cutoffTs")
    suspend fun deleteOlderThan(cutoffTs: Long)

    @Query("DELETE FROM activity_logs")
    suspend fun deleteAll()
}
