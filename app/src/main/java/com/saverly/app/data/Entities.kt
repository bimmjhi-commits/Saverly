package com.saverly.app.data

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "saved_messages")
data class SavedMessageEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0L,
    val sender: String,
    val conversationTitle: String,
    val text: String,
    val packageName: String,
    val isGroup: Boolean,
    val isDeleted: Boolean,
    val isPinned: Boolean,
    val timestamp: Long,
    val notificationKey: String
)

@Entity(tableName = "activity_logs")
data class ActivityLogEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0L,
    val dateKey: String,
    val actionType: String,
    val detail: String,
    val timestamp: Long
)
