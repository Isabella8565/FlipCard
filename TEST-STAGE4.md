# Stage 4 Test Instructions

## Server: http://localhost:8005

## Requirements from tasks.md:
- Follow-up list, sorted longest-since-contact first
- Flagging over 90 days
- Priority (High / Medium / Low) filters
- "Needs follow-up" / "Needs reminder" switches
- Filters on the Follow-up page

## Steps to Test:

### 1. **Clear Browser Cache** (Ctrl+Shift+R or Cmd+Shift+R)

### 2. **Navigate to**: http://localhost:8005

### 3. **Go to Follow-up Page** (click "Follow-up" tab)

### 4. **Test Core Features:**

#### **A. Default View**
- ✅ Contacts automatically sorted by days since last contact (longest first)
- ✅ "Days Since Contact" column shows number of days
- ✅ Contacts over 90 days flagged with "Over 90 days" warning
- ✅ Priority badges displayed (High/Medium/Low with colors)
- ✅ Status indicators for "Needs follow-up" and "Needs reminder"
- ✅ Your Dr. Sarah Johnson contact should appear in the list

#### **B. Priority Filter**
1. Select "High" from Priority dropdown
2. Click "Apply Filters"
3. Verify only High priority contacts shown
4. Test with "Medium" and "Low"
5. Click "Clear Filters" to reset

#### **C. Needs Follow-up Filter**
1. Check "Needs Follow-up" checkbox
2. Click "Apply Filters"
3. Verify only contacts with "Needs follow-up" = true shown
4. Click "Clear Filters" to reset

#### **D. Needs Reminder Filter**
1. Check "Needs Reminder" checkbox
2. Click "Apply Filters"
3. Verify only contacts with "Needs reminder" = true shown
4. Click "Clear Filters" to reset

#### **E. Combined Filters**
1. Select "High" priority AND check "Needs follow-up"
2. Click "Apply Filters"
3. Verify only High priority contacts that need follow-up shown

### 5. **Test Actions:**

#### **A. Record Follow-up**
1. Click "Record" button on any contact
2. Verify success message appears
3. Verify "Days Since Contact" resets to 0
4. Contact moves to bottom of list (sorted by last contact date)

#### **B. View Contact**
1. Click "View" button on any contact
2. Should navigate to Contacts page (implementation detail)
3. Or click anywhere on contact row (except buttons)
4. Should navigate to view contact details

#### **C. Contact Row Click**
1. Click anywhere on a contact row (not on buttons)
2. Should navigate to view contact details

### 6. **Test Edge Cases:**

#### **A. Empty State**
1. Apply filters that result in no matches
2. Verify "All caught up!" message appears
3. "Show All Contacts" button works

#### **B. Over 90 Days Flag**
1. Find contacts with >90 days since last contact
2. Verify "Over 90 days" flag appears
3. Verify red warning text "Time to follow up!"
4. Verify days number shown in red

### 7. **Test with Your Saved Contact (Dr. Sarah Johnson):**
- Verify she appears in the follow-up list
- Test recording a follow-up for her
- Test filtering by her priority
- Check her "needs follow-up" / "needs reminder" status

## Features Implemented:

### ✅ **Sorting**
- Contacts automatically sorted by days since last contact (descending)
- Longest-uncontacted contacts appear first

### ✅ **Flagging Over 90 Days**
- Visual flag "Over 90 days" with warning icon
- Days number shown in red
- "Time to follow up!" warning message
- Row highlighted with yellow background

### ✅ **Priority System**
- High/Medium/Low priority badges with colors
- Priority filter dropdown
- Visual distinction in table

### ✅ **Status Switches**
- "Needs follow-up" indicator (orange flag)
- "Needs reminder" indicator (green bell)
- Filter checkboxes for both statuses

### ✅ **Filters**
- Priority filter (All/High/Medium/Low)
- "Needs follow-up" checkbox filter
- "Needs reminder" checkbox filter
- Apply/Clear filter buttons

### ✅ **Actions**
- "Record" button to update last contact date
- "View" button to see contact details
- Row click to view contact details

### ✅ **Table Display**
- Clean, responsive table layout
- All key information visible
- Bilingual Chinese-English labels
- Mobile-responsive design

## Expected Results:
1. Follow-up list shows all contacts sorted by last contact date
2. Contacts over 90 days clearly flagged
3. Priority and status filters work correctly
4. "Record Follow-up" button updates contact timestamps
5. Navigation to contact details works
6. Your Dr. Sarah Johnson contact appears and is testable